import type { ScannedFileInput } from './types.js';
import { classifyFileKind, isScannableConfigPath } from './scanner/categories.js';
const MAX_FILES = 20;
const MAX_FILE_BYTES = 80_000;
export function parseGitHubRepoUrl(url: string): { owner: string; repo: string } | null {
  const trimmed = url.trim().replace(/\.git$/, '');
  const match = trimmed.match(/^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/?$/);
  if (!match) return null;
  return { owner: match[1], repo: match[2] };
}
function buildHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'GateLoom-Hackathon-v0.1',
  };
  const effective = token?.trim() || process.env.GITHUB_TOKEN;
  if (effective) {
    headers.Authorization = `Bearer ${effective}`;
  }
  return headers;
}
async function fetchText(url: string, token?: string): Promise<string | null> {
  const res = await fetch(url, { headers: buildHeaders(token), signal: AbortSignal.timeout(10_000) });
  if (!res.ok) return null;
  const text = await res.text();
  if (text.length > MAX_FILE_BYTES) return null;
  return text;
}
/**
 * Safely fetches ONLY configuration files (Dockerfile, docker-compose*.yml, .github/workflows/*.yml)
 * from a public GitHub repository. Never clones or executes untrusted repository code.
 */
export async function fetchGitHubConfigs(repoUrl: string, token?: string): Promise<ScannedFileInput[]> {
  const parsed = parseGitHubRepoUrl(repoUrl);
  if (!parsed) {
    throw new Error('Only https://github.com/<owner>/<repo> URLs are allowed.');
  }
  const { owner, repo } = parsed;
  const repoRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
    headers: buildHeaders(token),
    signal: AbortSignal.timeout(10_000),
  });
  if (!repoRes.ok) {
    throw new Error(`GitHub API returned HTTP ${repoRes.status} for ${owner}/${repo}.`);
  }
  const repoJson = (await repoRes.json()) as { default_branch?: string };
  const branch = repoJson.default_branch ?? 'main';
  const treeRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    { headers: buildHeaders(token), signal: AbortSignal.timeout(10_000) }
  );
  if (!treeRes.ok) {
    if (treeRes.status === 409) {
      throw new Error(`Repository ${owner}/${repo} is empty (no commits or files yet).`);
    }
    throw new Error(`Could not list repository tree (HTTP ${treeRes.status}).`);
  }
  const treeJson = (await treeRes.json()) as { tree?: Array<{ path: string; type: string }> };
  const candidates = (treeJson.tree ?? []).filter((entry) => {
    if (entry.type !== 'blob') return false;
    const lower = entry.path.toLowerCase();
    if (lower.startsWith('node_modules/') || lower.startsWith('dist/') || lower.startsWith('build/') || lower.startsWith('.git/')) {
      return false;
    }
    return isScannableConfigPath(entry.path);
  });
  // Prioritize root & high-impact config files (workflows, Docker, K8s, IaC, serverless, supply chain, secrets, governance)
  const KIND_PRIORITY: Record<string, number> = {
    workflow: 0,
    dockerfile: 1,
    compose: 2,
    kubernetes: 3,
    iac: 4,
    serverless: 5,
    ci_config: 6,
    secrets_headers: 7,
    supply_chain: 8,
    governance: 9,
  };
  candidates.sort((a, b) => {
    const depthDiff = a.path.split('/').length - b.path.split('/').length;
    if (depthDiff !== 0) return depthDiff;
    const pa = KIND_PRIORITY[classifyFileKind(a.path) ?? 'governance'] ?? 9;
    const pb = KIND_PRIORITY[classifyFileKind(b.path) ?? 'governance'] ?? 9;
    return pa - pb;
  });
  const selected = candidates.slice(0, MAX_FILES);
  if (selected.length === 0) {
    throw new Error('No scannable configuration files found (CI/CD, Docker, Kubernetes, Terraform/IaC, Serverless, package manifests, or security configs).');
  }
  const files: ScannedFileInput[] = [];
  for (const entry of selected) {
    const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}/${entry.path}`;
    const content = await fetchText(rawUrl, token);
    if (content !== null) {
      files.push({ path: entry.path, content, kind: classifyFileKind(entry.path) ?? undefined });
    }
  }
  if (files.length === 0) {
    throw new Error('Failed to fetch configuration file contents from GitHub.');
  }
  return files;
}
