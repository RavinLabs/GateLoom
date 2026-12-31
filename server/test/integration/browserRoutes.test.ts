import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import express from 'express';
import { AuthDb } from '../../src/auth/authDb.js';
import { registerBrowserRoutes, setLevel2BrowserOverride } from '../../src/routes/browser.js';

async function withApp<T>(authDb: AuthDb, fn: (base: string) => Promise<T>): Promise<T> {
  const app = express();
  app.use(express.json());
  registerBrowserRoutes(app, authDb);
  const server: Server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    setLevel2BrowserOverride(false);
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('browser routes enforce SSRF guards and Super Admin authorization for Level 2 toggle', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-browser-routes-'));
  const authDb = new AuthDb(path.join(tmpDir, 'auth.db'));
  try {
    const normalUser = authDb.upsertEmailUser('user@example.com', 'user');
    const adminUser = authDb.upsertEmailUser('admin@example.com', 'super_admin');
    const userSess = authDb.createSession(normalUser.id, 'web');
    const adminSess = authDb.createSession(adminUser.id, 'web');

    await withApp(authDb, async (base) => {
      // Status defaults to headers (Level 1)
      setLevel2BrowserOverride(false);
      const st0 = (await (await fetch(`${base}/api/browser/status`)).json()) as {
        level1: boolean;
        level2Enabled: boolean;
        mode: string;
      };
      assert.deepEqual(st0, { level1: true, level2Enabled: false, mode: 'headers' });

      // Missing URL and SSRF attempts -> 400
      assert.equal(
        (await fetch(`${base}/api/browser/scan`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ url: '' }),
        })).status,
        400,
      );
      assert.equal(
        (await fetch(`${base}/api/browser/scan`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ url: 'http://127.0.0.1:8787' }),
        })).status,
        400,
      );
      assert.equal(
        (await fetch(`${base}/api/browser/scan`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ url: 'file:///etc/passwd' }),
        })).status,
        400,
      );

      // Admin toggle denied without auth and for normal user
      assert.equal(
        (await fetch(`${base}/api/admin/browser-mode`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ enabled: true }),
        })).status,
        403,
      );
      assert.equal(
        (await fetch(`${base}/api/admin/browser-mode`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            Authorization: `Bearer ${userSess.rawToken}`,
          },
          body: JSON.stringify({ enabled: true }),
        })).status,
        403,
      );

      // Super Admin toggles Level 2 ON, reflected in /api/browser/status
      const toggleRes = await fetch(`${base}/api/admin/browser-mode`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          Authorization: `Bearer ${adminSess.rawToken}`,
        },
        body: JSON.stringify({ enabled: true }),
      });
      assert.equal(toggleRes.status, 200);
      assert.deepEqual(await toggleRes.json(), { level1: true, level2Enabled: true, mode: 'playwright' });

      const st1 = (await (await fetch(`${base}/api/browser/status`)).json()) as { mode: string; level2Enabled: boolean };
      assert.equal(st1.level2Enabled, true);
      assert.equal(st1.mode, 'playwright');
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
