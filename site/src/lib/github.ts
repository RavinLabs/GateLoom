/** Public GitHub API access shared by the stars and release UI. */
export interface GitHubRepo {
  stargazers_count: number;
  open_issues_count: number;
  forks_count: number;
  html_url: string;
  description: string | null;
}

export interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
  download_count: number;
  content_type: string;
}

export interface GitHubRelease {
  tag_name: string;
  name: string;
  html_url: string;
  published_at: string;
  assets: GitHubReleaseAsset[];
}

const REPO = 'RavinLabs/GateLoom';
const API = `https://api.github.com/repos/${REPO}`;
const TTL_MS = 5 * 60 * 1000;

let repoCache: { data: GitHubRepo; ts: number } | null = null;
let releaseCache: { data: GitHubRelease; ts: number } | null = null;
let releasesCache: { data: GitHubRelease[]; ts: number } | null = null;
let repoRequest: Promise<GitHubRepo | null> | null = null;
let releaseRequest: Promise<GitHubRelease | null> | null = null;
let releasesRequest: Promise<GitHubRelease[] | null> | null = null;

export async function fetchJson<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`GitHub API ${response.status}`);
    return response.json() as Promise<T>;
  } finally {
    clearTimeout(timeout);
  }
}

export async function getRepoData(): Promise<GitHubRepo | null> {
  if (repoCache && Date.now() - repoCache.ts < TTL_MS) return repoCache.data;
  if (repoRequest) return repoRequest;
  repoRequest = fetchJson<GitHubRepo>(API)
    .then((data) => {
      repoCache = { data, ts: Date.now() };
      return data;
    })
    .catch(() => null)
    .finally(() => { repoRequest = null; });
  return repoRequest;
}

export async function getLatestRelease(): Promise<GitHubRelease | null> {
  if (releaseCache && Date.now() - releaseCache.ts < TTL_MS) return releaseCache.data;
  if (releaseRequest) return releaseRequest;
  releaseRequest = fetchJson<GitHubRelease>(`${API}/releases/latest`)
    .then((data) => {
      releaseCache = { data, ts: Date.now() };
      return data;
    })
    .catch(() => null)
    .finally(() => { releaseRequest = null; });
  return releaseRequest;
}

export async function getRecentReleases(): Promise<GitHubRelease[] | null> {
  if (releasesCache && Date.now() - releasesCache.ts < TTL_MS) return releasesCache.data;
  if (releasesRequest) return releasesRequest;
  releasesRequest = fetchJson<GitHubRelease[]>(`${API}/releases?per_page=10`)
    .then((data) => {
      const list = Array.isArray(data) ? data : [];
      releasesCache = { data: list, ts: Date.now() };
      return list;
    })
    .catch(() => null)
    .finally(() => { releasesRequest = null; });
  return releasesRequest;
}

export async function getLatestDesktopRelease(): Promise<GitHubRelease | null> {
  const releases = await getRecentReleases();
  if (releases && releases.length > 0) {
    const withDesktop = releases.find((rel) =>
      rel.assets.some((asset) => /\.(exe|dmg|appimage|deb|rpm)$/i.test(asset.name)),
    );
    if (withDesktop) return withDesktop;
  }
  return getLatestRelease();
}

export const repoUrl = `https://github.com/${REPO}`;
export const issuesUrl = `${repoUrl}/issues`;
export const releasesUrl = `${repoUrl}/releases`;
export const latestReleaseUrl = `${releasesUrl}/latest`;
