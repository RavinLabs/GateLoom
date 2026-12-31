import { createGitHubPullRequestFromPatches, fetchGitHubRepoFilePayload } from './githubApp.js';

const MAX_DIFF_CHARS = 40_000;

function ghHeaders(token: string, accept = 'application/vnd.github+json'): Record<string, string> {
  return {
    Accept: accept,
    Authorization: `Bearer ${token}`,
    'User-Agent': 'GateLoom-PowerOps/0.57',
  };
}

export function parseOwnerRepo(repoUrlOrSlug: string): { owner: string; repo: string } {
  const raw = repoUrlOrSlug.trim();
  const urlMatch = raw.match(/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)/i);
  if (urlMatch) return { owner: urlMatch[1], repo: urlMatch[2].replace(/\.git$/i, '') };
  const slugMatch = raw.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
  if (slugMatch) return { owner: slugMatch[1], repo: slugMatch[2].replace(/\.git$/i, '') };
  throw new Error('Provide a valid GitHub repo (owner/repo or https://github.com/owner/repo).');
}

export async function getPullRequestDiff(
  owner: string,
  repo: string,
  prNumber: number,
  token: string,
): Promise<{ prNumber: number; diff: string; truncated: boolean }> {
  const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/pulls/${prNumber}`, {
    headers: ghHeaders(token, 'application/vnd.github.v3.diff'),
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`Failed to fetch PR #${prNumber} diff (HTTP ${res.status}).`);
  const full = await res.text();
  const truncated = full.length > MAX_DIFF_CHARS;
  return { prNumber, diff: truncated ? `${full.slice(0, MAX_DIFF_CHARS)}\n[diff truncated]` : full, truncated };
}

export async function commentOnPullRequest(
  owner: string,
  repo: string,
  prNumber: number,
  body: string,
  token: string,
): Promise<{ id: number; htmlUrl: string }> {
  const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/issues/${prNumber}/comments`, {
    method: 'POST',
    headers: { ...ghHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ body }),
    signal: AbortSignal.timeout(12_000),
  });
  const data = (await res.json().catch(() => ({}))) as { id?: number; html_url?: string; message?: string };
  if (!res.ok) throw new Error(data.message || `Failed to post PR comment (HTTP ${res.status}).`);
  return { id: data.id ?? 0, htmlUrl: data.html_url ?? '' };
}

export async function listRepoBranches(
  owner: string,
  repo: string,
  token: string,
): Promise<Array<{ name: string; protected: boolean; sha: string }>> {
  const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/branches?per_page=100`, {
    headers: ghHeaders(token),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Failed to list branches (HTTP ${res.status}).`);
  const rows = (await res.json()) as Array<{ name: string; protected?: boolean; commit?: { sha?: string } }>;
  return rows.map((b) => ({ name: b.name, protected: Boolean(b.protected), sha: b.commit?.sha ?? '' }));
}

export async function createRepoBranch(
  owner: string,
  repo: string,
  branchName: string,
  fromBranch: string,
  token: string,
): Promise<{ ref: string; sha: string }> {
  const cleanBranch = branchName.trim().replace(/^refs\/heads\//, '');
  if (!/^[A-Za-z0-9._/-]+$/.test(cleanBranch) || cleanBranch.includes('..')) {
    throw new Error(`Invalid branch name: ${branchName}`);
  }
  const refRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/git/ref/heads/${encodeURIComponent(fromBranch)}`,
    { headers: ghHeaders(token), signal: AbortSignal.timeout(10_000) },
  );
  if (!refRes.ok) throw new Error(`Base branch "${fromBranch}" not found (HTTP ${refRes.status}).`);
  const refData = (await refRes.json()) as { object?: { sha?: string } };
  const sha = refData.object?.sha;
  if (!sha) throw new Error(`Could not resolve SHA for base branch "${fromBranch}".`);

  const createRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/git/refs`, {
    method: 'POST',
    headers: { ...ghHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ ref: `refs/heads/${cleanBranch}`, sha }),
    signal: AbortSignal.timeout(10_000),
  });
  const created = (await createRes.json().catch(() => ({}))) as { ref?: string; message?: string };
  if (!createRes.ok) throw new Error(created.message || `Failed to create branch (HTTP ${createRes.status}).`);
  return { ref: created.ref ?? `refs/heads/${cleanBranch}`, sha };
}

/**
 * Create or update a single file via GitHub Contents API.
 * Works on BOTH existing repositories AND completely empty repositories (initializes first commit + branch).
 */
export async function commitRepoFile(
  owner: string,
  repo: string,
  filePath: string,
  content: string,
  message: string,
  branch: string,
  token: string,
): Promise<{ path: string; branch: string; commitSha: string; htmlUrl: string; created: boolean }> {
  const cleanPath = filePath.trim().replace(/^\/+/, '');
  if (!cleanPath || cleanPath.includes('..')) {
    throw new Error(`Invalid repository file path: ${filePath}`);
  }
  const encodedPath = cleanPath.split('/').map(encodeURIComponent).join('/');
  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${encodedPath}`;
  const cleanBranch = branch.trim() || 'main';

  // Fetch existing file SHA if updating (404 / 409 means creating new file or empty repo).
  let existingSha: string | undefined;
  try {
    const getRes = await fetch(`${url}?ref=${encodeURIComponent(cleanBranch)}`, {
      headers: ghHeaders(token),
      signal: AbortSignal.timeout(10_000),
    });
    if (getRes.ok) {
      const data = (await getRes.json()) as { sha?: string };
      existingSha = data.sha;
    }
  } catch {
    // proceed as create
  }

  const body: Record<string, unknown> = {
    message: message.trim() || `chore: ${existingSha ? 'update' : 'add'} ${cleanPath}`,
    content: Buffer.from(content, 'utf8').toString('base64'),
    branch: cleanBranch,
  };
  if (existingSha) body.sha = existingSha;

  const putRes = await fetch(url, {
    method: 'PUT',
    headers: { ...ghHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const putData = (await putRes.json().catch(() => ({}))) as {
    content?: { path?: string; html_url?: string };
    commit?: { sha?: string; html_url?: string };
    message?: string;
  };
  if (!putRes.ok) {
    throw new Error(putData.message || `Failed to commit ${cleanPath} (HTTP ${putRes.status}).`);
  }
  return {
    path: putData.content?.path ?? cleanPath,
    branch: cleanBranch,
    commitSha: putData.commit?.sha ?? '',
    htmlUrl: putData.commit?.html_url ?? putData.content?.html_url ?? '',
    created: !existingSha,
  };
}

export async function searchRepoCode(
  owner: string,
  repo: string,
  query: string,
  token: string,
): Promise<Array<{ path: string; htmlUrl: string; score: number }>> {
  const q = `${query.trim()} repo:${owner}/${repo}`;
  const res = await fetch(`https://api.github.com/search/code?q=${encodeURIComponent(q)}&per_page=25`, {
    headers: ghHeaders(token),
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`GitHub code search failed (HTTP ${res.status}).`);
  const data = (await res.json()) as { items?: Array<{ path: string; html_url: string; score?: number }> };
  return (data.items ?? []).map((item) => ({
    path: item.path,
    htmlUrl: item.html_url,
    score: item.score ?? 0,
  }));
}

/**
 * Opens a Dependabot-style single-package version bump PR updating `package.json`.
 * Never modifies unrelated files or secret paths.
 */
export async function createOsvBumpPullRequest(
  owner: string,
  repo: string,
  packageName: string,
  fixedVersion: string,
  token: string,
  manifestPath = 'package.json',
): Promise<{ number: number; url: string; branch: string; updatedFrom: string; updatedTo: string }> {
  const file = await fetchGitHubRepoFilePayload(owner, repo, manifestPath, 'HEAD', token);
  if (file.binary || typeof file.content !== 'string') {
    throw new Error(`Could not read ${manifestPath} as UTF-8 text.`);
  }
  const pkg = JSON.parse(file.content) as Record<string, Record<string, string> | undefined>;
  let oldVersion: string | null = null;
  for (const section of ['dependencies', 'devDependencies', 'optionalDependencies']) {
    const map = pkg[section];
    if (map && typeof map[packageName] === 'string') {
      oldVersion = map[packageName];
      const prefix = oldVersion.startsWith('^') ? '^' : oldVersion.startsWith('~') ? '~' : '';
      map[packageName] = `${prefix}${fixedVersion}`;
    }
  }
  if (!oldVersion) {
    throw new Error(`Package "${packageName}" was not found directly in ${manifestPath}.`);
  }
  const slug = packageName.replace(/[^a-z0-9]/gi, '-').slice(0, 20);
  const verSlug = fixedVersion.replace(/[^a-z0-9.-]/gi, '');
  const branchName = `gateloom/bump-${slug}-${verSlug}`;
  const updatedContent = JSON.stringify(pkg, null, 2) + '\n';
  const pr = await createGitHubPullRequestFromPatches({
    owner,
    repo,
    branchName,
    title: `chore(deps): bump ${packageName} from ${oldVersion} to ${fixedVersion}`,
    body: `Automated security dependency bump generated by GateLoom for \`${packageName}\` (${oldVersion} → ${fixedVersion}) in \`${manifestPath}\`.\n\nPlease review and let CI verify tests before merging.`,
    files: [{ path: manifestPath, content: updatedContent }],
    token,
  });
  return { number: pr.number, url: pr.url, branch: branchName, updatedFrom: oldVersion, updatedTo: fixedVersion };
}
