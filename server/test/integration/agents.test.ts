import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AgentRunner, mapWithConcurrency } from '../../src/agents/index.js';
import { AuditLog } from '../../src/core/audit.js';
import { resolveProviderConfig } from '../../src/config.js';
import { DEMO_PRESETS } from '../../src/core/demos.js';
import { executeScanPipeline } from '../../src/core/pipeline.js';

test('mapWithConcurrency preserves order under bounded parallelism', async () => {
  const input = [30, 5, 20, 1, 10];
  const results = await mapWithConcurrency(input, 2, async (n) => {
    await new Promise((r) => setTimeout(r, n));
    return n * 2;
  });
  assert.deepEqual(results, [60, 10, 40, 2, 20]);
});

test('AgentRunner records failed subagents and rethrows for supervisor handling', async () => {
  const runner = new AgentRunner(new AuditLog());
  const root = runner.createRoot('supervisor', 'test run');
  await assert.rejects(
    runner.spawn('broken', root.id, 'will fail', async () => {
      throw new Error('boom');
    }),
    /boom/
  );
  const failed = runner.records.find((a) => a.name === 'broken');
  assert.equal(failed?.status, 'failed');
  assert.equal(failed?.parentId, root.id);
});

test('pipeline spawns a supervisor agent tree with per-file scanner and patcher subagents', async () => {
  const preset = DEMO_PRESETS[0];
  const run = await executeScanPipeline('paste', preset.id, preset.files, resolveProviderConfig({}));

  assert.equal(run.status, 'completed');
  const root = run.agents.find((a) => a.name === 'supervisor');
  assert.ok(root, 'supervisor root agent exists');
  assert.equal(root.status, 'completed');

  const scanners = run.agents.filter((a) => a.name.startsWith('scanner:'));
  const patchers = run.agents.filter((a) => a.name.startsWith('patcher:'));
  assert.equal(scanners.length, preset.files.length);
  assert.equal(patchers.length, preset.files.length);
  assert.ok(scanners.every((a) => a.parentId === root.id && a.status === 'completed'));
  assert.ok(patchers.every((a) => a.parentId === root.id));

  const spawnedEvents = run.auditTrail.filter((e) => e.stage === 'agent/spawned');
  assert.ok(spawnedEvents.length >= preset.files.length * 2 + 1);
});
