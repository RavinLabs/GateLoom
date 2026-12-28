import type { ScannedFileInput } from './types.js';

const MAX_FILES = 6;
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
    throw new Error(`Could not list repository tree (HTTP ${treeRes.status}).`);
  }

  const treeJson = (await treeRes.json()) as { tree?: Array<{ path: string; type: string }> };
  const candidates = (treeJson.tree ?? []).filter((entry) => {
    if (entry.type !== 'blob') return false;
    const lower = entry.path.toLowerCase();
    const base = lower.split('/').pop() ?? lower;
    const isWorkflow = lower.startsWith('.github/workflows/') && (lower.endsWith('.yml') || lower.endsWith('.yaml'));
    const isDockerfile = base === 'dockerfile' || base.endsWith('.dockerfile');
    const isCompose = base.includes('compose') && (base.endsWith('.yml') || base.endsWith('.yaml'));
    return isWorkflow || isDockerfile || isCompose;
  });

  // Prioritize workflows + root Dockerfile + compose up to MAX_FILES
  candidates.sort((a, b) => a.path.split('/').length - b.path.split('/').length);
  const selected = candidates.slice(0, MAX_FILES);

  if (selected.length === 0) {
    throw new Error('No Dockerfile, docker-compose*.yml, or .github/workflows/*.yml files found in this repo.');
  }

  const files: ScannedFileInput[] = [];
  for (const entry of selected) {
    const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}/${entry.path}`;
    const content = await fetchText(rawUrl, token);
    if (content !== null) {
      files.push({ path: entry.path, content });
    }
  }

  if (files.length === 0) {
    throw new Error('Failed to fetch configuration file contents from GitHub.');
  }
  return files;
}
