import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveProviderConfig } from '../../src/config.js';
import { executeScanPipeline } from '../../src/core/pipeline.js';
import type { ScannedFileInput } from '../../src/types.js';

const FILES: ScannedFileInput[] = [
  { path: 'Dockerfile', content: 'FROM node\nUSER root\n' },
];

test('pipeline stamps sessionId/conversationId on the run and into the audit ingest event', async () => {
  const run = await executeScanPipeline('paste', 'session-test', FILES, resolveProviderConfig({}), {
    sessionId: 'sess-test-123',
  });
  assert.equal(run.sessionId, 'sess-test-123');
  assert.equal(run.conversationId, 'sess-test-123');
  assert.ok(run.auditTrail.some((e) => e.message.includes('session=sess-test-123')));
});

test('pipeline without meta leaves session ids undefined (CLI/generic callers unaffected)', async () => {
  const run = await executeScanPipeline('paste', 'no-session', FILES, resolveProviderConfig({}));
  assert.equal(run.sessionId, undefined);
  assert.equal(run.conversationId, undefined);
});
