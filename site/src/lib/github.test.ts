import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

describe('github lib', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('fetchJson parses a successful response', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi.fn().mockResolvedValue({ stargazers_count: 42 }),
    });

    const { fetchJson } = await import('../lib/github');
    const data = await fetchJson<{ stargazers_count: number }>(
      'https://api.github.com/repos/RavinLabs/GateLoom',
    );
    expect(data.stargazers_count).toBe(42);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('fetchJson throws on a non-ok response', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 403 });

    const { fetchJson } = await import('../lib/github');
    await expect(
      fetchJson('https://api.github.com/repos/RavinLabs/GateLoom'),
    ).rejects.toThrow('GitHub API 403');
  });

  it('getRepoData returns null when fetch fails', async () => {
    fetchMock.mockRejectedValueOnce(new Error('rate limited'));

    const { getRepoData } = await import('../lib/github');
    const data = await getRepoData();
    expect(data).toBeNull();
  });

  it('getLatestRelease returns the published asset download URLs', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi.fn().mockResolvedValue({
        tag_name: 'v1.2.3',
        name: 'GateLoom v1.2.3',
        html_url: 'https://github.com/RavinLabs/GateLoom/releases/tag/v1.2.3',
        published_at: '2026-12-28T00:00:00Z',
        assets: [{
          name: 'gateloom-v1.2.3-bundle.zip',
          browser_download_url: 'https://github.com/RavinLabs/GateLoom/releases/download/v1.2.3/gateloom-v1.2.3-bundle.zip',
          size: 2048,
          download_count: 7,
          content_type: 'application/zip',
        }],
      }),
    });

    const { getLatestRelease } = await import('../lib/github');
    const release = await getLatestRelease();
    expect(release?.tag_name).toBe('v1.2.3');
    expect(release?.assets[0]?.browser_download_url).toContain('/releases/download/v1.2.3/');
  });
});
