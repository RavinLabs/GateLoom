import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CliClientError,
  fetchHealth,
  remoteDownload,
  remoteHistory,
  remoteScan,
  remoteScanById,
} from '../../src/cli/commands/client.js';
import { executeComposerMessage } from '../../src/composer/service.js';
import { resolveProviderConfig } from '../../src/config.js';
import type { RunStore } from '../../src/core/store.js';
import { fakeRun } from '../fixtures/runs.js';

type FetchFn = typeof fetch;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function stubFetch(handler: (url: string, init?: RequestInit) => Response): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    return handler(url, init);
  }) as FetchFn;
  return () => {
    globalThis.fetch = original;
  };
}

test('cli client: health/scan/history/show/download against stubbed server', async () => {
  const restore = stubFetch((url, init) => {
    if (url.endsWith('/api/health')) return json({ ok: true });
    if (url.endsWith('/api/scans') && init?.method === 'POST') return json({ id: 'srv1', status: 'completed' }, 201);
    if (url.endsWith('/api/scans')) return json([{ id: 'srv1' }]);
    if (url.includes('/diff')) return new Response('diff-body', { status: 200 });
    if (url.includes('/api/scans/srv1')) return json({ id: 'srv1' });
    return json({}, 404);
  });
  try {
    assert.deepEqual(await fetchHealth('http://x.test'), { ok: true });
    const run = await remoteScan('http://x.test', { repoUrl: 'https://github.com/o/r' });
    assert.equal(run.id, 'srv1');
    assert.equal((await remoteHistory('http://x.test')).length, 1);
    assert.equal((await remoteScanById('http://x.test', 'srv1')).id, 'srv1');
    assert.equal(await remoteDownload('http://x.test', 'srv1', 'diff'), 'diff-body');
  } finally {
    restore();
  }
});

test('cli client: server error bodies and unreachable server become CliClientError', async () => {
  let restore = stubFetch(() => json({ error: 'boom from server' }, 500));
  try {
    await assert.rejects(remoteScanById('http://x.test', 'nope'), CliClientError);
  } finally {
    restore();
  }
  restore = stubFetch(() => {
    throw new Error('ECONNREFUSED');
  });
  try {
    await assert.rejects(fetchHealth('http://127.0.0.1:9'), /Cannot reach GateLoom server/);
  } finally {
    restore();
  }
});

function fakeStoreWith(run: ReturnType<typeof fakeRun>): RunStore {
  return {
    list: () => [{ id: run.id, sourceType: run.sourceType, sourceRef: run.sourceRef, llmMode: run.llmMode, createdAt: run.createdAt, summary: run.summary }],
    get: (id: string) => (id === run.id ? run : undefined),
    save: () => {},
    remove: () => false,
    clear: () => 0,
  } as unknown as RunStore;
}

test('composer service: explain without query, export with explicit id, scan_repo via stubbed GitHub', async () => {
  const run = fakeRun({
    id: 'svc1',
    chains: [
      {
        id: 'CF-001:T', chainId: 'CF-001', severity: 'critical', title: 'leak', whyCrossFileMatters: 'why',
        explanation: 'explained chain', relatedFindingIds: [], links: [], status: 'active',
      } as never,
    ],
  });
  const deps = { store: fakeStoreWith(run), providerConfig: resolveProviderConfig({}) };

  const explained = await executeComposerMessage('explain', deps);
  assert.equal(explained.intent.kind, 'explain');
  assert.match(explained.reply, /CF-001/);

  const exported = await executeComposerMessage('export audit svc1', deps);
  assert.equal(exported.downloadUrl, '/api/scans/svc1/audit');

  const missing = await executeComposerMessage('show deadbeef', deps);
  assert.match(missing.reply, /No such scan/);
});

test('composer service: scan_repo intent fetches via GitHub API (stubbed) and stamps session', async () => {
  const restore = stubFetch((url) => {
    if (url === 'https://api.github.com/repos/o/r') return json({ default_branch: 'main' });
    if (url.includes('/git/trees/main')) return json({ tree: [{ path: 'Dockerfile', type: 'blob' }] });
    if (url.startsWith('https://raw.githubusercontent.com/')) return new Response('FROM node\nUSER node\nCMD ["node","i.js"]\n', { status: 200 });
    return json({}, 404);
  });
  const saved: string[] = [];
  const store = {
    list: () => [],
    get: () => undefined,
    save: (r: { id: string }) => void saved.push(r.id),
    remove: () => false,
    clear: () => 0,
  } as unknown as RunStore;
  try {
    const res = await executeComposerMessage('scan https://github.com/o/r', {
      store,
      providerConfig: resolveProviderConfig({}),
      sessionId: 'sess-svc-repo',
    });
    assert.equal(res.intent.kind, 'scan_repo');
    assert.equal(res.scan?.sessionId, 'sess-svc-repo');
    assert.equal(saved.length, 1);
  } finally {
    restore();
  }
});

test('composer service: github_connect with PATH emptied reports gh unavailable guidance', async () => {
  const prevPath = process.env.PATH;
  process.env.PATH = '';
  try {
    const res = await executeComposerMessage('connect github', {
      store: fakeStoreWith(fakeRun()),
      providerConfig: resolveProviderConfig({}),
    });
    assert.equal(res.intent.kind, 'github_connect');
    assert.match(res.reply, /not found|token/i);
  } finally {
    if (prevPath === undefined) delete process.env.PATH;
    else process.env.PATH = prevPath;
  }
});
