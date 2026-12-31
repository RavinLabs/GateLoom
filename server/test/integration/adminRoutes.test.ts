import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import express from 'express';
import { AuthDb } from '../../src/auth/authDb.js';
import { registerAuthRoutes } from '../../src/routes/auth.js';
import type { RunStore } from '../../src/core/store.js';
import { fakeRun } from '../fixtures/runs.js';

async function withAdminApp<T>(authDb: AuthDb, store: RunStore, fn: (base: string) => Promise<T>): Promise<T> {
  const app = express();
  app.use(express.json());
  registerAuthRoutes(app, authDb, store);
  const server: Server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('admin routes cover overview, system stats, role, revoke-sessions, scan purge, app unlink, suspend, delete, and audit export', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-admin-routes-'));
  const prevCwd = process.cwd();
  process.chdir(tmpDir);
  try {
    const { RunStore } = await import('../../src/core/store.js');
    const authDb = new AuthDb(path.join(tmpDir, 'data', 'gateloom.db'));
    const store = new RunStore();

    const admin = authDb.upsertEmailUser('admin@example.com', 'super_admin');
    const member = authDb.upsertGitHubUser({ id: '42', login: 'octo', avatarUrl: '' });
    const adminSess = authDb.createSession(admin.id, 'web');
    const memberSess = authDb.createSession(member.id, 'web');
    const adminHdr = { Authorization: `Bearer ${adminSess.rawToken}`, 'Content-Type': 'application/json' };
    const memberHdr = { Authorization: `Bearer ${memberSess.rawToken}`, 'Content-Type': 'application/json' };

    authDb.linkGitHubInstallation({
      installationId: '999',
      userId: member.id,
      accountLogin: 'octo-org',
      accountType: 'Organization',
    });
    store.save(fakeRun({ id: 'adm-scan-1' }), member.id);

    await withAdminApp(authDb, store, async (base) => {
      // Non-admin blocked everywhere
      assert.equal((await fetch(`${base}/api/admin/overview`, { headers: memberHdr })).status, 403);
      assert.equal((await fetch(`${base}/api/admin/audit/export`, { headers: memberHdr })).status, 403);
      assert.equal(
        (await fetch(`${base}/api/admin/users/${member.id}/role`, {
          method: 'POST',
          headers: memberHdr,
          body: JSON.stringify({ role: 'super_admin' }),
        })).status,
        403,
      );

      // Overview returns enriched metadata + VPS system stats (never secrets/source)
      const ov = (await (await fetch(`${base}/api/admin/overview`, { headers: adminHdr })).json()) as {
        totalUsers: number;
        totalScans: number;
        totalInstallations: number;
        installations: Array<{ installationId: string }>;
        system: { nodeVersion: string; uptimeSec: number; rssBytes: number; dbSizeBytes: number };
      };
      assert.equal(ov.totalUsers, 2);
      assert.equal(ov.totalScans, 1);
      assert.equal(ov.totalInstallations, 1);
      assert.equal(ov.installations[0].installationId, '999');
      assert.ok(ov.system.nodeVersion.startsWith('v'));
      assert.ok(ov.system.rssBytes > 0);

      // Self-demote & self-suspend blocked
      assert.equal(
        (await fetch(`${base}/api/admin/users/${admin.id}/role`, {
          method: 'POST',
          headers: adminHdr,
          body: JSON.stringify({ role: 'user' }),
        })).status,
        400,
      );
      assert.equal(
        (await fetch(`${base}/api/admin/users/${admin.id}/suspend`, {
          method: 'POST',
          headers: adminHdr,
          body: JSON.stringify({ suspended: true }),
        })).status,
        400,
      );

      // Role update + revoke sessions + purge scans + unlink installation
      assert.equal(
        (await fetch(`${base}/api/admin/users/${member.id}/role`, {
          method: 'POST',
          headers: adminHdr,
          body: JSON.stringify({ role: 'super_admin' }),
        })).status,
        200,
      );
      const revRes = (await (
        await fetch(`${base}/api/admin/users/${member.id}/revoke-sessions`, { method: 'POST', headers: adminHdr })
      ).json()) as { revoked: number };
      assert.equal(revRes.revoked, 1);
      assert.equal(authDb.verifySession(memberSess.rawToken), null);

      const purgeRes = (await (
        await fetch(`${base}/api/admin/users/${member.id}/scans`, { method: 'DELETE', headers: adminHdr })
      ).json()) as { removedScans: number };
      assert.equal(purgeRes.removedScans, 1);
      assert.equal(store.list(member.id).length, 0);

      assert.equal(
        (await fetch(`${base}/api/admin/installations/999`, { method: 'DELETE', headers: adminHdr })).status,
        200,
      );
      assert.equal(
        (await fetch(`${base}/api/admin/installations/999`, { method: 'DELETE', headers: adminHdr })).status,
        404,
      );

      // Audit export JSON
      const expRes = await fetch(`${base}/api/admin/audit/export`, { headers: adminHdr });
      assert.equal(expRes.status, 200);
      assert.match(expRes.headers.get('content-disposition') ?? '', /gateloom-admin-audit\.json/);
      const expBody = (await expRes.json()) as { count: number; events: unknown[] };
      assert.ok(expBody.count >= 4);

      // Delete member
      assert.equal(
        (await fetch(`${base}/api/admin/users/${member.id}`, { method: 'DELETE', headers: adminHdr })).status,
        200,
      );
    });
  } finally {
    process.chdir(prevCwd);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
