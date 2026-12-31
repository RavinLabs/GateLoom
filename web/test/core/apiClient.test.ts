import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  clearScans,
  deleteScan,
  discoverLlmModels,
  fetchGhRepos,
  fetchGhStatus,
  fetchScan,
  fetchScans,
  postComposer,
  runScan,
  validateGitHubToken,
} from '../../src/api/api.ts';

function stubFetch(handler: (url: string, init?: RequestInit) => Response) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      return handler(url, init);
    })
  );
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('api client success paths', () => {
  it('runScan posts payload and returns parsed run', async () => {
    stubFetch((url, init) => {
      expect(url).toContain('/api/scans');
      expect(JSON.parse(String(init?.body))).toMatchObject({ repoUrl: 'https://github.com/o/r' });
      return json({ id: 'r1', status: 'completed' }, 201);
    });
    const run = await runScan({ repoUrl: 'https://github.com/o/r' });
    expect(run.id).toBe('r1');
  });

  it('fetchScans/fetchScan/clearScans/deleteScan', async () => {
    stubFetch((url, init) => {
      if (url.endsWith('/api/scans') && init?.method === 'DELETE') return json({ ok: true, removed: 3 });
      if (url.endsWith('/api/scans')) return json([{ id: 'a' }]);
      if (url.includes('/api/scans/a') && init?.method === 'DELETE') return json({ ok: true });
      if (url.includes('/api/scans/a')) return json({ id: 'a' });
      return json({}, 404);
    });
    expect(await fetchScans()).toHaveLength(1);
    expect((await fetchScan('a')).id).toBe('a');
    expect(await clearScans()).toBe(3);
    await expect(deleteScan('a')).resolves.toBeUndefined();
  });

  it('postComposer forwards message + sessionId', async () => {
    stubFetch((_url, init) => {
      const body = JSON.parse(String(init?.body)) as { sessionId?: string };
      expect(body.sessionId).toBe('sess-1');
      return json({ reply: 'hi', intent: { kind: 'doctor' } });
    });
    const res = await postComposer('doctor', { sessionId: 'sess-1' });
    expect(res.reply).toBe('hi');
  });

  it('discoverLlmModels preserves model metadata; validate + gh repos parse', async () => {
    stubFetch((url) => {
      if (url.includes('/api/llm/models')) return json({ models: [{ id: 'm-a', contextWindowTokens: 65_536 }, { id: 'm-b' }] });
      if (url.includes('/api/github/validate')) return json({ user: { login: 'octocat', id: 1 } });
      if (url.includes('/api/github/gh-repos')) return json({ repos: [{ fullName: 'o/r' }] });
      if (url.includes('/api/github/gh-status')) return json({ available: true, authenticated: true, login: 'octocat', detail: 'ok' });
      return json({}, 404);
    });
    expect(await discoverLlmModels('https://api.openai.com/v1', 'k')).toEqual([
      { id: 'm-a', contextWindowTokens: 65_536 },
      { id: 'm-b' },
    ]);
    expect((await validateGitHubToken('tok')).login).toBe('octocat');
    expect((await fetchGhRepos())[0].fullName).toBe('o/r');
    expect((await fetchGhStatus()).authenticated).toBe(true);
  });
});

describe('api client error paths', () => {
  it('runScan/postComposer surface server error messages', async () => {
    stubFetch(() => json({ error: 'server exploded' }, 500));
    await expect(runScan({ repoUrl: 'https://github.com/o/r' })).rejects.toThrow('server exploded');
    await expect(postComposer('doctor')).rejects.toThrow('server exploded');
  });

  it('deleteScan rejects on 404 with server message', async () => {
    stubFetch(() => json({ error: 'Scan run not found' }, 404));
    await expect(deleteScan('missing')).rejects.toThrow('Scan run not found');
  });

  it('discoverLlmModels rejects with provider error text', async () => {
    stubFetch(() => json({ error: 'Invalid provider base URL' }, 400));
    await expect(discoverLlmModels('bad', '')).rejects.toThrow('Invalid provider base URL');
  });

  it('fetchScans returns [] cleanly on HTTP 401 without crashing UI', async () => {
    stubFetch(() => json({ error: 'Authentication required.' }, 401));
    expect(await fetchScans()).toEqual([]);
  });
});
