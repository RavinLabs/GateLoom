/**
 * GitHub account helpers for the "Connect GitHub" workspace flow.
 * The user's token is supplied per-request by the browser, forwarded only to
 * api.github.com, and never stored server-side.
 */
export interface GitHubUser {
  login: string;
  id: number;
  avatarUrl?: string;
}
export interface GitHubRepoSummary {
  fullName: string;
  htmlUrl: string;
  private: boolean;
  description: string | null;
  updatedAt: string;
}
export function ghHeaders(token: string): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'User-Agent': 'GateLoom-Hackathon-v0.1',
  };
}
export class GitHubApiError extends Error {
  readonly code = 'GITHUB_API';
  constructor(
    message: string,
    readonly status?: number
  ) {
    super(message);
    this.name = 'GitHubApiError';
  }
}
export async function validateGitHubToken(token: string): Promise<GitHubUser> {
  const trimmed = token.trim();
  if (!trimmed) throw new GitHubApiError('GitHub token is empty.');
  const res = await fetch('https://api.github.com/user', {
    headers: ghHeaders(trimmed),
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 401) throw new GitHubApiError('GitHub rejected this token (401). Check it is a valid read token.', 401);
  if (!res.ok) throw new GitHubApiError(`GitHub user lookup failed: HTTP ${res.status}`, res.status);
  const data = (await res.json()) as { login: string; id: number; avatar_url?: string };
  return { login: data.login, id: data.id, avatarUrl: data.avatar_url };
}
export async function listUserRepos(token: string, max = 30): Promise<GitHubRepoSummary[]> {
  const trimmed = token.trim();
  if (!trimmed) throw new GitHubApiError('GitHub token is empty.');
  const url = `https://api.github.com/user/repos?per_page=${Math.min(100, Math.max(1, max))}&sort=updated&affiliation=owner,collaborator`;
  const res = await fetch(url, {
    headers: ghHeaders(trimmed),
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 401) throw new GitHubApiError('GitHub rejected this token (401).', 401);
  if (!res.ok) throw new GitHubApiError(`GitHub repo list failed: HTTP ${res.status}`, res.status);
  const data = (await res.json()) as Array<{
    full_name: string;
    html_url: string;
    private: boolean;
    description: string | null;
    updated_at: string;
  }>;
  return data.map((r) => ({
    fullName: r.full_name,
    htmlUrl: r.html_url,
    private: r.private,
    description: r.description,
    updatedAt: r.updated_at,
  }));
}
