import type { ScannedFileInput } from '../types.js';
import { classifyFileKind, isScannableConfigPath } from '../scanner/categories.js';
import type { RepoCoverageSummary } from '../scanner/sast/appSecurityCode.js';
const MAX_FILES = 60;
const MAX_FILE_BYTES = 120_000;
const MAX_LOCKFILE_BYTES = 2_000_000;
const FETCH_CONCURRENCY = 8;

export interface GitHubRepoSnapshot {
  files: ScannedFileInput[];
  coverage: RepoCoverageSummary;
}

function isLockfilePath(p: string): boolean {
  const base = p.toLowerCase().split('/').pop() ?? '';
  return base === 'package-lock.json' || base === 'pnpm-lock.yaml' || base === 'yarn.lock' || base === 'go.sum' || base === 'cargo.lock';
}

function detectStacksFromTree(paths: string[]): string[] {
  const lower = paths.map((p) => p.toLowerCase());
  const stacks: string[] = [];
  if (lower.some((p) => p.endsWith('next.config.js') || p.endsWith('next.config.mjs') || p.endsWith('next.config.ts'))) stacks.push('Next.js');
  if (lower.some((p) => p.endsWith('package.json'))) stacks.push('Node.js');
  if (lower.some((p) => p.endsWith('tsconfig.json'))) stacks.push('TypeScript');
  if (lower.some((p) => p.endsWith('dockerfile') || p.includes('compose'))) stacks.push('Docker');
  if (lower.some((p) => p.endsWith('.tf') || p.endsWith('.bicep'))) stacks.push('IaC/Terraform');
  if (lower.some((p) => p.includes('/k8s/') || p.startsWith('k8s/') || p.endsWith('chart.yaml'))) stacks.push('Kubernetes');
  if (lower.some((p) => p.endsWith('requirements.txt') || p.endsWith('pyproject.toml'))) stacks.push('Python');
  if (lower.some((p) => p.endsWith('go.mod'))) stacks.push('Go');
  if (lower.some((p) => p.endsWith('cargo.toml'))) stacks.push('Rust');
  return stacks;
}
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
async function fetchText(url: string, token?: string, maxBytes = MAX_FILE_BYTES): Promise<string | null> {
  const res = await fetch(url, { headers: buildHeaders(token), signal: AbortSignal.timeout(10_000) });
  if (!res.ok) return null;
  const text = await res.text();
  if (text.length > maxBytes) return null;
  return text;
}
/**
 * Reads the full Git tree once (zero clone), detects the real stack, and fetches
 * all configs, lockfiles, framework configs, and security-critical code files in parallel.
 */
export async function fetchGitHubRepoSnapshot(repoUrl: string, token?: string): Promise<GitHubRepoSnapshot> {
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
  const allBlobs = (treeJson.tree ?? []).filter((entry) => entry.type === 'blob').map((e) => e.path);
  const lowerBlobs = allBlobs.map((p) => p.toLowerCase());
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
  for (let i = 0; i < selected.length; i += FETCH_CONCURRENCY) {
    const batch = selected.slice(i, i + FETCH_CONCURRENCY);
    const fetched = await Promise.all(
      batch.map(async (entry) => {
        const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}/${entry.path}`;
        const maxBytes = isLockfilePath(entry.path) ? MAX_LOCKFILE_BYTES : MAX_FILE_BYTES;
        const content = await fetchText(rawUrl, token, maxBytes);
        if (content === null) return null;
        return { path: entry.path, content, kind: classifyFileKind(entry.path) ?? undefined } as ScannedFileInput;
      }),
    );
    for (const item of fetched) {
      if (item) files.push(item);
    }
  }
  if (files.length === 0) {
    throw new Error('Failed to fetch configuration file contents from GitHub.');
  }
  const coverage: RepoCoverageSummary = {
    totalTreeFiles: allBlobs.length,
    scannedFiles: files.length,
    hasCiWorkflows: lowerBlobs.some((p) => p.startsWith('.github/workflows/') && (p.endsWith('.yml') || p.endsWith('.yaml'))),
    hasCodeowners: lowerBlobs.some((p) => p.endsWith('/codeowners') || p === 'codeowners'),
    hasSecurityPolicy: lowerBlobs.some((p) => p.endsWith('/security.md') || p === 'security.md'),
    hasLockfile: lowerBlobs.some((p) => isLockfilePath(p)),
    detectedStacks: detectStacksFromTree(allBlobs),
  };
  return { files, coverage };
}

/** Backwards-compatible helper returning only the scanned file inputs. */
export async function fetchGitHubConfigs(repoUrl: string, token?: string): Promise<ScannedFileInput[]> {
  const snapshot = await fetchGitHubRepoSnapshot(repoUrl, token);
  return snapshot.files;
}
