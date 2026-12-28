import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { app } from '../../src/app.js';
import { INSECURE_DOCKERFILE } from '../fixtures/configs.js';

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

test('HTTP branches: localPath guard, missing scan 404s, empty composer 400, github validate empty 400', async () => {
  const prev = process.env.GATELOOM_ALLOW_LOCAL_PATHS;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-http-branch-'));
  fs.writeFileSync(path.join(dir, 'Dockerfile'), INSECURE_DOCKERFILE, 'utf8');
  try {
    await withServer(async (base) => {
      delete process.env.GATELOOM_ALLOW_LOCAL_PATHS;
      const disabled = await fetch(`${base}/api/scans`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ localPath: dir }),
      });
      assert.equal(disabled.status, 403);

      process.env.GATELOOM_ALLOW_LOCAL_PATHS = '1';
      const created = (await (
        await fetch(`${base}/api/scans`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ localPath: dir, sessionId: 'http-branch-session' }),
        })
      ).json()) as { id: string; sessionId?: string; summary: { totalFindings: number } };
      assert.ok(created.id);
      assert.equal(created.sessionId, 'http-branch-session');
      assert.ok(created.summary.totalFindings > 0);
      await fetch(`${base}/api/scans/${created.id}`, { method: 'DELETE' });

      assert.equal((await fetch(`${base}/api/scans/does-not-exist`)).status, 404);
      assert.equal((await fetch(`${base}/api/scans/does-not-exist/diff`)).status, 404);
      assert.equal((await fetch(`${base}/api/scans/does-not-exist`, { method: 'DELETE' })).status, 404);

      const emptyComposer = await fetch(`${base}/api/composer`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: '   ' }),
      });
      assert.equal(emptyComposer.status, 400);

      const badProvider = await fetch(`${base}/api/scans`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          files: [{ path: 'Dockerfile', content: INSECURE_DOCKERFILE }],
          llm: { baseUrl: 'not-a-url' },
        }),
      });
      assert.equal(badProvider.status, 400);
    });
  } finally {
    if (prev === undefined) delete process.env.GATELOOM_ALLOW_LOCAL_PATHS;
    else process.env.GATELOOM_ALLOW_LOCAL_PATHS = prev;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('HTTP branches: github repos without any token (PATH emptied so gh cannot resolve) -> 400', async () => {
  const prevPath = process.env.PATH;
  process.env.PATH = '';
  try {
    await withServer(async (base) => {
      const res = await fetch(`${base}/api/github/repos`);
      assert.equal(res.status, 400);
      const body = (await res.json()) as { error: string };
      assert.match(body.error, /token|empty/i);
    });
  } finally {
    if (prevPath === undefined) delete process.env.PATH;
    else process.env.PATH = prevPath;
  }
});
