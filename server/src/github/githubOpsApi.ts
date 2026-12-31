import { ghHeaders, GitHubApiError } from './githubApi.js';

export interface GitHubPullRequest {
  number: number;
  title: string;
  state: string;
  user: string;
  headRef: string;
  baseRef: string;
  htmlUrl: string;
  updatedAt: string;
  draft: boolean;
}
export interface GitHubPullFile {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
}
export interface GitHubWorkflow {
  id: number;
  name: string;
  path: string;
  state: string;
  htmlUrl: string;
}
export interface GitHubWorkflowRun {
  id: number;
  name: string;
  headBranch: string;
  event: string;
  status: string;
  conclusion: string | null;
  htmlUrl: string;
  createdAt: string;
}
export function parseOwnerRepo(input: string): { owner: string; repo: string } {
  const cleaned = input.trim().replace(/\.git$/, '');
  const urlMatch = cleaned.match(/^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/?$/);
  if (urlMatch) return { owner: urlMatch[1], repo: urlMatch[2] };
  const slugMatch = cleaned.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
  if (slugMatch) return { owner: slugMatch[1], repo: slugMatch[2] };
  throw new GitHubApiError(`Invalid GitHub repository "${input}". Use owner/repo or https://github.com/owner/repo.`, 400);
}
async function ghFetchJson<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { ...ghHeaders(token), ...(init?.headers ?? {}) },
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 401) throw new GitHubApiError('GitHub rejected auth token (401).', 401);
  if (res.status === 403) throw new GitHubApiError('GitHub refused request (403 — check token scope or rate limit).', 403);
  if (res.status === 404) throw new GitHubApiError('Repository or resource not found on GitHub (404).', 404);
  if (!res.ok) throw new GitHubApiError(`GitHub API error: HTTP ${res.status}`, res.status);
  if (res.status === 204) return {} as T;
  const text = await res.text();
  if (!text) return {} as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new GitHubApiError(`Invalid JSON from GitHub API (HTTP ${res.status}).`, res.status);
  }
}
export async function listPullRequests(
  token: string,
  repoRef: string,
  state: 'open' | 'closed' | 'all' = 'open',
  perPage = 20
): Promise<GitHubPullRequest[]> {
  const { owner, repo } = parseOwnerRepo(repoRef);
  const url = `https://api.github.com/repos/${owner}/${repo}/pulls?state=${state}&per_page=${Math.min(50, Math.max(1, perPage))}&sort=updated&direction=desc`;
  const data = await ghFetchJson<Array<Record<string, unknown>>>(url, token);
  return data.map((p) => ({
    number: Number(p.number),
    title: String(p.title ?? ''),
    state: String(p.state ?? 'open'),
    user: String((p.user as { login?: string } | undefined)?.login ?? 'unknown'),
    headRef: String((p.head as { ref?: string } | undefined)?.ref ?? ''),
    baseRef: String((p.base as { ref?: string } | undefined)?.ref ?? ''),
    htmlUrl: String(p.html_url ?? ''),
    updatedAt: String(p.updated_at ?? ''),
    draft: p.draft === true,
  }));
}
export async function getPullRequestFiles(
  token: string,
  repoRef: string,
  prNumber: number
): Promise<GitHubPullFile[]> {
  const { owner, repo } = parseOwnerRepo(repoRef);
  const url = `https://api.github.com/repos/${owner}/${repo}/pulls/${prNumber}/files?per_page=100`;
  const data = await ghFetchJson<Array<{ filename: string; status: string; additions: number; deletions: number }>>(url, token);
  return data.map((f) => ({
    filename: f.filename,
    status: f.status,
    additions: f.additions,
    deletions: f.deletions,
  }));
}
export async function listWorkflows(token: string, repoRef: string): Promise<GitHubWorkflow[]> {
  const { owner, repo } = parseOwnerRepo(repoRef);
  const url = `https://api.github.com/repos/${owner}/${repo}/actions/workflows`;
  const data = await ghFetchJson<{ workflows?: Array<Record<string, unknown>> }>(url, token);
  return (data.workflows ?? []).map((w) => ({
    id: Number(w.id),
    name: String(w.name ?? ''),
    path: String(w.path ?? ''),
    state: String(w.state ?? ''),
    htmlUrl: String(w.html_url ?? ''),
  }));
}
export async function listWorkflowRuns(
  token: string,
  repoRef: string,
  perPage = 15
): Promise<GitHubWorkflowRun[]> {
  const { owner, repo } = parseOwnerRepo(repoRef);
  const url = `https://api.github.com/repos/${owner}/${repo}/actions/runs?per_page=${Math.min(50, Math.max(1, perPage))}`;
  const data = await ghFetchJson<{ workflow_runs?: Array<Record<string, unknown>> }>(url, token);
  return (data.workflow_runs ?? []).map((r) => ({
    id: Number(r.id),
    name: String(r.name ?? ''),
    headBranch: String(r.head_branch ?? ''),
    event: String(r.event ?? ''),
    status: String(r.status ?? ''),
    conclusion: r.conclusion ? String(r.conclusion) : null,
    htmlUrl: String(r.html_url ?? ''),
    createdAt: String(r.created_at ?? ''),
  }));
}
export async function dispatchWorkflow(
  token: string,
  repoRef: string,
  workflowId: string | number,
  ref = 'main'
): Promise<{ ok: true }> {
  const { owner, repo } = parseOwnerRepo(repoRef);
  const url = `https://api.github.com/repos/${owner}/${repo}/actions/workflows/${encodeURIComponent(String(workflowId))}/dispatches`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { ...ghHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ ref }),
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status !== 204 && !res.ok) {
    throw new GitHubApiError(`Workflow dispatch failed: HTTP ${res.status} (ensure workflow has workflow_dispatch trigger and token has actions:write scope).`, res.status);
  }
  return { ok: true };
}
export async function rerunWorkflowRun(
  token: string,
  repoRef: string,
  runId: number
): Promise<{ ok: true }> {
  const { owner, repo } = parseOwnerRepo(repoRef);
  const url = `https://api.github.com/repos/${owner}/${repo}/actions/runs/${runId}/rerun`;
  const res = await fetch(url, {
    method: 'POST',
    headers: ghHeaders(token),
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status !== 201 && !res.ok) {
    throw new GitHubApiError(`Workflow rerun failed: HTTP ${res.status} (token needs actions:write scope).`, res.status);
  }
  return { ok: true };
}
export interface GitHubContributionDay {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}
export interface GitHubActivity {
  login: string;
  totalContributions: number;
  from: string;
  to: string;
  weeks: GitHubContributionDay[][];
}
/** Fetches the authenticated user's REAL GitHub contribution calendar via GraphQL. */
export async function fetchGitHubActivity(token: string): Promise<GitHubActivity> {
  const query = `{
    viewer {
      login
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
            }
          }
        }
      }
    }
  }`;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { ...ghHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new GitHubApiError(`GitHub GraphQL activity request failed: HTTP ${res.status}`, res.status);
  }
  const json = (await res.json()) as {
    data?: {
      viewer?: {
        login: string;
        contributionsCollection: {
          contributionCalendar: {
            totalContributions: number;
            weeks: Array<{ contributionDays: Array<{ date: string; contributionCount: number }> }>;
          };
        };
      };
    };
    errors?: Array<{ message: string }>;
  };
  if (json.errors?.length || !json.data?.viewer) {
    throw new GitHubApiError(json.errors?.[0]?.message ?? 'Unable to read GitHub contribution calendar.');
  }
  const viewer = json.data.viewer;
  const cal = viewer.contributionsCollection.contributionCalendar;
  const rawWeeks = cal.weeks.slice(-26); // Last ~6 months for crisp readable grid
  const flatCounts = rawWeeks.flatMap((w) => w.contributionDays.map((d) => d.contributionCount));
  const maxCount = Math.max(1, ...flatCounts);
  const toLevel = (count: number): 0 | 1 | 2 | 3 | 4 => {
    if (count <= 0) return 0;
    const ratio = count / maxCount;
    if (ratio < 0.25) return 1;
    if (ratio < 0.5) return 2;
    if (ratio < 0.75) return 3;
    return 4;
  };
  const weeks = rawWeeks.map((w) =>
    w.contributionDays.map((d) => ({
      date: d.date,
      count: d.contributionCount,
      level: toLevel(d.contributionCount),
    }))
  );
  const allDays = weeks.flat();
  return {
    login: viewer.login,
    totalContributions: cal.totalContributions,
    from: allDays[0]?.date ?? '',
    to: allDays[allDays.length - 1]?.date ?? '',
    weeks,
  };
}
