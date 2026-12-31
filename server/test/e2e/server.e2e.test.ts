import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawn, type ChildProcess } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { INSECURE_WORKFLOW } from '../fixtures/configs.js';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const serverJs = path.join(serverDir, 'dist/src/index.js');
const PORT = 18765;

async function waitForHealth(base: string, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('server did not become healthy in time');
}

test('E2E server process: boot, scan via HTTP, diff contains verified permissions patch', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-e2e-server-'));
  const child: ChildProcess = spawn(process.execPath, [serverJs], {
    cwd: serverDir,
    env: { ...process.env, PORT: String(PORT), GATELOOM_REQUIRE_AUTH: '0', GATELOOM_DATA_DIR: dataDir },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const base = `http://127.0.0.1:${PORT}`;
  let scanId: string | null = null;
  try {
    await waitForHealth(base);

    const created = (await (
      await fetch(`${base}/api/scans`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          files: [{ path: '.github/workflows/ci.yml', content: INSECURE_WORKFLOW }],
          sessionId: 'e2e-server-session',
        }),
      })
    ).json()) as { id: string; sessionId?: string; summary: { totalFindings: number } };
    scanId = created.id;
    assert.equal(created.sessionId, 'e2e-server-session');
    assert.ok(created.summary.totalFindings > 0);

    const diff = await (await fetch(`${base}/api/scans/${created.id}/diff`)).text();
    assert.match(diff, /permissions:/);

    const audit = (await (await fetch(`${base}/api/scans/${created.id}/audit`)).json()) as {
      auditChainValid: boolean;
    };
    assert.equal(audit.auditChainValid, true);
  } finally {
    if (scanId) {
      await fetch(`${base}/api/scans/${scanId}`, { method: 'DELETE' }).catch(() => {});
    }
    child.kill('SIGTERM');
    await new Promise((resolve) => child.once('exit', resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
