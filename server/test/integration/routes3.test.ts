import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { app } from '../../src/app.js';

async function withServer<T>(fn: (base: string) => Promise<T>): Promise<T> {
  const server: Server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('github routes without any token (PATH emptied so gh cannot resolve) -> 401 per route', async () => {
  const prevPath = process.env.PATH;
  process.env.PATH = '';
  try {
    await withServer(async (base) => {
      const urls: Array<[string, RequestInit]> = [
        ['/api/github/pulls?repo=o/r', {}],
        ['/api/github/pulls/7/files?repo=o/r', {}],
        ['/api/github/actions/workflows?repo=o/r', {}],
        ['/api/github/actions/runs?repo=o/r', {}],
        ['/api/github/actions/dispatch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ repo: 'o/r', workflowId: 11 }) }],
        ['/api/github/actions/runs/99/rerun', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ repo: 'o/r' }) }],
      ];
      for (const [url, init] of urls) {
        const res = await fetch(`${base}${url}`, init);
        assert.equal(res.status, 401, `${url} should be 401 without a token`);
      }
    });
  } finally {
    if (prevPath === undefined) delete process.env.PATH;
    else process.env.PATH = prevPath;
  }
});

test('llm test route: invalid base URL -> 400 with ok:false; gh-login/start returns documented shape', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/llm/test`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ baseUrl: 'not-a-url' }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { ok: boolean; error: string };
    assert.equal(body.ok, false);

    // Avoid spawning an interactive `gh auth login --web` process on unauthenticated CI runners.
    const prevPath = process.env.PATH;
    process.env.PATH = '';
    try {
      const login = (await (await fetch(`${base}/api/github/gh-login/start`, { method: 'POST' })).json()) as {
        started: boolean;
        detail: string;
      };
      assert.equal(typeof login.started, 'boolean');
      assert.equal(typeof login.detail, 'string');
    } finally {
      if (prevPath === undefined) delete process.env.PATH;
      else process.env.PATH = prevPath;
    }
  });
});

test('workspace routes: disabled branches for projects/file, enabled list + oversize file 413', async () => {
  const prev = process.env.GATELOOM_ALLOW_LOCAL_PATHS;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-ws3-'));
  fs.writeFileSync(path.join(dir, 'big.txt'), 'x'.repeat(130_000), 'utf8');
  try {
    await withServer(async (base) => {
      delete process.env.GATELOOM_ALLOW_LOCAL_PATHS;
      assert.equal((await fetch(`${base}/api/workspace/projects`)).status, 403);
      assert.equal(
        (await fetch(`${base}/api/workspace/projects`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ path: dir }),
        })).status,
        403
      );
      assert.equal((await fetch(`${base}/api/workspace/projects/some-id`, { method: 'DELETE' })).status, 403);
      assert.equal(
        (await fetch(`${base}/api/workspace/file?root=${encodeURIComponent(dir)}&path=big.txt`)).status,
        403
      );

      process.env.GATELOOM_ALLOW_LOCAL_PATHS = '1';
      const list = (await (await fetch(`${base}/api/workspace/projects`)).json()) as { projects: unknown[] };
      assert.ok(Array.isArray(list.projects));
      const big = await fetch(
        `${base}/api/workspace/file?root=${encodeURIComponent(dir)}&path=${encodeURIComponent('big.txt')}`
      );
      assert.equal(big.status, 413);
    });
  } finally {
    if (prev === undefined) delete process.env.GATELOOM_ALLOW_LOCAL_PATHS;
    else process.env.GATELOOM_ALLOW_LOCAL_PATHS = prev;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
