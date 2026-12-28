import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { app } from '../../src/app.js';
import { INSECURE_WORKFLOW } from '../fixtures/configs.js';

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

test('HTTP API: health, scan paste flow, composer doctor, invalid llm models', async () => {
  await withServer(async (base) => {
    const health = (await (await fetch(`${base}/api/health`)).json()) as { ok: boolean; llmMode: string };
    assert.equal(health.ok, true);
    assert.ok(['live_llm', 'deterministic_fallback'].includes(health.llmMode));

    const created = (await (
      await fetch(`${base}/api/scans`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ files: [{ path: '.github/workflows/ci.yml', content: INSECURE_WORKFLOW }] }),
      })
    ).json()) as { id: string; findings: Array<{ ruleId: string }>; agents: unknown[]; auditChainValid: boolean };
    assert.ok(created.id);
    assert.ok(created.findings.some((f) => f.ruleId === 'GH-001'));
    assert.ok(created.agents.length > 0);
    assert.equal(created.auditChainValid, true);

    try {
      const composer = (await (
        await fetch(`${base}/api/composer`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ message: 'doctor' }),
        })
      ).json()) as { intent: { kind: string }; reply: string };
      assert.equal(composer.intent.kind, 'doctor');
      assert.match(composer.reply, /Node/);

      const badModels = await fetch(`${base}/api/llm/models`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ baseUrl: 'not-a-url' }),
      });
      assert.equal(badModels.status, 400);

      const diff = await (await fetch(`${base}/api/scans/${created.id}/diff`)).text();
      assert.match(diff, /permissions:/);
    } finally {
      await fetch(`${base}/api/scans/${created.id}`, { method: 'DELETE' });
    }
  });
});
