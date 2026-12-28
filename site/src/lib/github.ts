/**
 * Lightweight GitHub data fetcher for the marketing site.
 * Fetches real-time stars / open issues for RavinLabs/GateLoom with a short
 * in-memory TTL cache so we never hammer the public API on every render.
 */
export interface GitHubRepo {
  stargazers_count: number;
  open_issues_count: number;
  forks_count: number;
  watchers_count: number;
  html_url: string;
  description: string | null;
}

const REPO = 'RavinLabs/GateLoom';
const API = `https://api.github.com/repos/${REPO}`;
const TTL_MS = 5 * 60 * 1000; // 5 minutes

let cache: { data: GitHubRepo; ts: number } | null = null;

export async function fetchJson<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`GitHub API ${res.status}`);
    return res.json();
  } finally {
    clearTimeout(timeout);
  }
}

export async function getRepoData(): Promise<GitHubRepo | null> {
  const now = Date.now();
  if (cache && now - cache.ts < TTL_MS) return cache.data;
  try {
    const data = await fetchJson<GitHubRepo>(API);
    cache = { data, ts: now };
    return data;
  } catch {
    // Public API may be rate-limited or offline. Return null so the UI degrades
    // gracefully to a static label instead of breaking.
    return null;
  }
}

export const repoUrl = `https://github.com/${REPO}`;
export const issuesUrl = `${repoUrl}/issues`;
export const releasesUrl = `${repoUrl}/releases`;
export const sponsorsUrl = `https://github.com/sponsors/RavinLabs`;
