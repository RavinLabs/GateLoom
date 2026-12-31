import crypto from 'node:crypto';
import type { TreeNode } from '../routes/workspace.js';
import { guessMimeType, isBinaryPreviewExt, looksBinaryBuffer, MAX_PREVIEW_BINARY_BYTES, MAX_PREVIEW_TEXT_BYTES } from '../core/fileMime.js';

const SECRET_FILE_RE = /(^|\/)\.env($|\.)|(\.pem|\.key|\.p12|\.pfx|(^|\/)id_rsa|(^|\/)id_ed25519)$/i;
const IGNORED_PREFIXES = ['node_modules/', '.git/', 'dist/', 'build/', '.next/', '__pycache__/', '.venv/', 'coverage/'];
const MAX_TREE_NODES = 400;

interface CachedToken {
  token: string;
  expiresAtMs: number;
}

const tokenCache = new Map<string, CachedToken>();

function base64Url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function getPrivateKeyPem(): string {
  return (process.env.GITHUB_APP_PRIVATE_KEY ?? '').replace(/\\n/g, '\n').trim();
}

export function getGitHubAppConfig() {
  const appId = (process.env.GITHUB_APP_ID ?? '').trim();
  const slug = (process.env.GITHUB_APP_SLUG ?? '').trim();
  const privateKey = getPrivateKeyPem();
  const webhookSecret = (process.env.GITHUB_APP_WEBHOOK_SECRET ?? '').trim();
  const configured = Boolean(appId && slug && privateKey);
  return {
    configured,
    appId,
    slug,
    privateKey,
    webhookSecret,
    installUrl: slug ? `https://github.com/apps/${encodeURIComponent(slug)}/installations/new` : '',
  };
}

/** Sign an RS256 GitHub App JWT (valid 9 minutes) using Node's built-in `crypto.sign`. */
export function signGitHubAppJwt(appId: string, privateKeyPem: string, nowSec = Math.floor(Date.now() / 1000)): string {
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64Url(JSON.stringify({ iat: nowSec - 60, exp: nowSec + 540, iss: appId }));
  const signingInput = `${header}.${payload}`;
  const sig = crypto.sign('RSA-SHA256', Buffer.from(signingInput), privateKeyPem);
  return `${signingInput}.${sig.toString('base64url')}`;
}

/** Constant-time verification of GitHub webhook `X-Hub-Signature-256` header. */
export function verifyGitHubWebhookSignature(rawBody: Buffer, signatureHeader: string | undefined, secret: string): boolean {
  if (!secret || !signatureHeader || !signatureHeader.startsWith('sha256=')) return false;
  const expected = `sha256=${crypto.createHmac('sha256', secret).update(rawBody).digest('hex')}`;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signatureHeader, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function isSecretRepoPath(relPath: string): boolean {
  return SECRET_FILE_RE.test(relPath.replace(/\\/g, '/'));
}

/** Exchange the App JWT for a short-lived (1 hour) installation access token. */
export async function getInstallationAccessToken(installationId: string): Promise<string> {
  const cached = tokenCache.get(installationId);
  if (cached && cached.expiresAtMs > Date.now() + 120_000) return cached.token;

  const cfg = getGitHubAppConfig();
  if (!cfg.configured) {
    throw new Error('GitHub App is not configured (set GITHUB_APP_ID, GITHUB_APP_SLUG, GITHUB_APP_PRIVATE_KEY).');
  }
  const jwt = signGitHubAppJwt(cfg.appId, cfg.privateKey);
  const res = await fetch(`https://api.github.com/app/installations/${encodeURIComponent(installationId)}/access_tokens`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${jwt}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'GateLoom-GitHub-App',
    },
  });
  if (!res.ok) {
    throw new Error(`Failed to mint installation token (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as { token: string; expires_at: string };
  tokenCache.set(installationId, {
    token: data.token,
    expiresAtMs: Date.parse(data.expires_at),
  });
  return data.token;
}

/**
 * Resolves a short-lived (1 hour, cached) GitHub App installation token for a user's
 * linked installations. When `repoHint` contains `owner/repo`, prefers the installation
 * matching that exact owner. Returns `undefined` safely if unconfigured or unavailable.
 */
export async function resolveUserGitHubAppToken(
  installations: Array<{ installationId: string; accountLogin: string }>,
  repoHint?: string,
): Promise<string | undefined> {
  if (!getGitHubAppConfig().configured || installations.length === 0) return undefined;
  let ownerHint = '';
  if (repoHint) {
    const m = repoHint.match(/github\.com\/([^/\s]+)\//i) || repoHint.match(/^([^/\s]+)\/[^/\s]+$/);
    if (m) ownerHint = m[1].toLowerCase();
  }
  const chosen =
    (ownerHint && installations.find((i) => i.accountLogin.toLowerCase() === ownerHint)) ||
    installations[0];
  try {
    return await getInstallationAccessToken(chosen.installationId);
  } catch {
    return undefined;
  }
}

export async function fetchInstallationAccount(installationId: string): Promise<{ login: string; type: string }> {
  const cfg = getGitHubAppConfig();
  if (!cfg.configured) return { login: installationId, type: 'User' };
  const jwt = signGitHubAppJwt(cfg.appId, cfg.privateKey);
  const res = await fetch(`https://api.github.com/app/installations/${encodeURIComponent(installationId)}`, {
    headers: {
      Authorization: `Bearer ${jwt}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'GateLoom-GitHub-App',
    },
  });
  if (!res.ok) return { login: installationId, type: 'User' };
  const data = (await res.json()) as { account?: { login?: string; type?: string } };
  return { login: data.account?.login ?? installationId, type: data.account?.type ?? 'User' };
}

/**
 * Finds GitHub App installations belonging strictly to `accountLogin` (exact case-insensitive match).
 * Never returns installations owned by any other GitHub user or organization.
 */
export async function findUserAppInstallations(
  accountLogin: string,
): Promise<Array<{ installationId: string; accountLogin: string; accountType: string }>> {
  const cfg = getGitHubAppConfig();
  const target = accountLogin.trim().toLowerCase();
  if (!cfg.configured || !target || target.includes('@')) return [];
  try {
    const jwt = signGitHubAppJwt(cfg.appId, cfg.privateKey);
    const res = await fetch('https://api.github.com/app/installations?per_page=100', {
      headers: {
        Authorization: `Bearer ${jwt}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'GateLoom-GitHub-App',
      },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as Array<{
      id: number;
      account?: { login?: string; type?: string };
    }>;
    return data
      .filter((inst) => inst.account?.login?.toLowerCase() === target)
      .map((inst) => ({
        installationId: String(inst.id),
        accountLogin: inst.account?.login ?? accountLogin,
        accountType: inst.account?.type ?? 'User',
      }));
  } catch {
    return [];
  }
}

export interface GitHubAppRepo {
  id: number;
  fullName: string;
  owner: string;
  name: string;
  defaultBranch: string;
  private: boolean;
  installationId: string;
}

export async function listInstallationRepos(installationId: string): Promise<GitHubAppRepo[]> {
  const token = await getInstallationAccessToken(installationId);
  const res = await fetch('https://api.github.com/installation/repositories?per_page=100', {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'GateLoom-GitHub-App',
    },
  });
  if (!res.ok) {
    throw new Error(`Failed to list installation repositories (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as {
    repositories?: Array<{
      id: number;
      full_name: string;
      name: string;
      default_branch: string;
      private: boolean;
      owner: { login: string };
    }>;
  };
  return (data.repositories ?? []).map((r) => ({
    id: r.id,
    fullName: r.full_name,
    owner: r.owner.login,
    name: r.name,
    defaultBranch: r.default_branch || 'main',
    private: Boolean(r.private),
    installationId,
  }));
}

/** Build a nested `TreeNode[]` from GitHub's flat recursive git tree response. */
export function buildNestedTree(entries: Array<{ path: string; type: string; size?: number }>): TreeNode[] {
  const root: TreeNode[] = [];
  const dirMap = new Map<string, TreeNode>();
  let count = 0;

  const ensureDir = (dirPath: string): TreeNode => {
    const existing = dirMap.get(dirPath);
    if (existing) return existing;
    const parts = dirPath.split('/');
    const name = parts[parts.length - 1];
    const node: TreeNode = { name, relPath: dirPath, kind: 'dir', children: [] };
    dirMap.set(dirPath, node);
    if (parts.length === 1) {
      root.push(node);
    } else {
      const parent = ensureDir(parts.slice(0, -1).join('/'));
      parent.children!.push(node);
    }
    return node;
  };

  for (const ent of entries) {
    if (count >= MAX_TREE_NODES) break;
    if (ent.type !== 'blob') continue;
    const rel = ent.path.replace(/^\/+/, '');
    if (IGNORED_PREFIXES.some((p) => rel.startsWith(p))) continue;
    if (isSecretRepoPath(rel)) continue;
    count += 1;
    const parts = rel.split('/');
    const name = parts[parts.length - 1];
    const leaf: TreeNode = { name, relPath: rel, kind: 'file', size: ent.size };
    if (parts.length === 1) {
      root.push(leaf);
    } else {
      const parent = ensureDir(parts.slice(0, -1).join('/'));
      parent.children!.push(leaf);
    }
  }

  const sortNodes = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => (a.kind !== b.kind ? (a.kind === 'dir' ? -1 : 1) : a.name.localeCompare(b.name)));
    for (const n of nodes) {
      if (n.children) sortNodes(n.children);
    }
  };
  sortNodes(root);
  return root;
}

export async function fetchGitHubRepoTree(
  owner: string,
  repo: string,
  branch: string,
  token?: string,
): Promise<TreeNode[]> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'GateLoom-GitHub-App',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    { headers },
  );
  // GitHub returns HTTP 409 when a repository is completely empty (no commits yet).
  if (res.status === 409) {
    return [];
  }
  if (!res.ok) {
    throw new Error(`Could not load repository tree (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as { tree?: Array<{ path: string; type: string; size?: number }> };
  return buildNestedTree(data.tree ?? []);
}

export interface GitHubFilePayload {
  content: string;
  encoding: 'utf8' | 'base64';
  mimeType: string;
  size: number;
  binary: boolean;
}

export async function fetchGitHubRepoFilePayload(
  owner: string,
  repo: string,
  filePath: string,
  ref: string,
  token?: string,
): Promise<GitHubFilePayload> {
  if (isSecretRepoPath(filePath)) {
    throw new Error('Reading secret files (.env, keys, certs) is blocked.');
  }
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github.raw+json',
    'User-Agent': 'GateLoom-GitHub-App',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
  const res = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}?ref=${encodeURIComponent(ref)}`,
    { headers },
  );
  if (!res.ok) {
    throw new Error(`Could not read file (HTTP ${res.status}).`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const mimeType = guessMimeType(filePath);
  const binary = isBinaryPreviewExt(filePath) || looksBinaryBuffer(buf);
  const limit = binary ? MAX_PREVIEW_BINARY_BYTES : MAX_PREVIEW_TEXT_BYTES;
  if (buf.byteLength > limit) {
    throw new Error(`File is too large to preview (${Math.round(buf.byteLength / 1024)} KB > ${Math.round(limit / 1024)} KB).`);
  }
  return {
    content: binary ? buf.toString('base64') : buf.toString('utf8'),
    encoding: binary ? 'base64' : 'utf8',
    mimeType,
    size: buf.byteLength,
    binary,
  };
}

export async function fetchGitHubRepoFile(
  owner: string,
  repo: string,
  filePath: string,
  ref: string,
  token?: string,
): Promise<string> {
  const payload = await fetchGitHubRepoFilePayload(owner, repo, filePath, ref, token);
  return payload.content;
}

export interface PullRequestFileUpdate {
  path: string;
  content: string;
}

export async function createGitHubPullRequestFromPatches(opts: {
  owner: string;
  repo: string;
  branchName: string;
  title: string;
  body: string;
  files: PullRequestFileUpdate[];
  token: string;
}): Promise<{ number: number; url: string; branch: string }> {
  const baseHeaders = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${opts.token}`,
    'User-Agent': 'GateLoom-Security-App',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const apiBase = `https://api.github.com/repos/${encodeURIComponent(opts.owner)}/${encodeURIComponent(opts.repo)}`;

  const repoRes = await fetch(apiBase, { headers: baseHeaders });
  if (!repoRes.ok) throw new Error(`Cannot access repository (HTTP ${repoRes.status}).`);
  const repoJson = (await repoRes.json()) as { default_branch?: string };
  const defaultBranch = repoJson.default_branch || 'main';

  const refRes = await fetch(`${apiBase}/git/ref/heads/${encodeURIComponent(defaultBranch)}`, { headers: baseHeaders });
  if (!refRes.ok) throw new Error(`Cannot read default branch ref (HTTP ${refRes.status}).`);
  const refJson = (await refRes.json()) as { object?: { sha?: string } };
  const baseSha = refJson.object?.sha;
  if (!baseSha) throw new Error('Missing base commit SHA on default branch.');

  const createRefRes = await fetch(`${apiBase}/git/refs`, {
    method: 'POST',
    headers: baseHeaders,
    body: JSON.stringify({ ref: `refs/heads/${opts.branchName}`, sha: baseSha }),
  });
  if (!createRefRes.ok && createRefRes.status !== 422) {
    throw new Error(`Could not create branch ${opts.branchName} (HTTP ${createRefRes.status}).`);
  }

  for (const file of opts.files) {
    if (isSecretRepoPath(file.path)) {
      throw new Error(`Refusing to modify secret file path: ${file.path}`);
    }
    const encPath = file.path.split('/').map(encodeURIComponent).join('/');
    const curRes = await fetch(`${apiBase}/contents/${encPath}?ref=${encodeURIComponent(opts.branchName)}`, {
      headers: baseHeaders,
    });
    const curSha = curRes.ok ? ((await curRes.json()) as { sha?: string }).sha : undefined;
    const putRes = await fetch(`${apiBase}/contents/${encPath}`, {
      method: 'PUT',
      headers: baseHeaders,
      body: JSON.stringify({
        message: `fix(security): apply GateLoom verified patch to ${file.path}`,
        content: Buffer.from(file.content, 'utf8').toString('base64'),
        branch: opts.branchName,
        ...(curSha ? { sha: curSha } : {}),
      }),
    });
    if (!putRes.ok) {
      throw new Error(`Failed updating ${file.path} on branch ${opts.branchName} (HTTP ${putRes.status}).`);
    }
  }

  const prRes = await fetch(`${apiBase}/pulls`, {
    method: 'POST',
    headers: baseHeaders,
    body: JSON.stringify({
      title: opts.title,
      body: opts.body,
      head: opts.branchName,
      base: defaultBranch,
    }),
  });
  if (!prRes.ok) {
    const errText = await prRes.text().catch(() => '');
    throw new Error(`Failed creating Pull Request (HTTP ${prRes.status}): ${errText.slice(0, 180)}`);
  }
  const prJson = (await prRes.json()) as { number: number; html_url: string };
  return { number: prJson.number, url: prJson.html_url, branch: opts.branchName };
}
