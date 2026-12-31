import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execAgentTool } from '../../src/composer/agentTools.js';
import { compactHistory } from '../../src/composer/compact.js';
import {
  clearSessionPermissions,
  isAlwaysAllowed,
  pendingPermissionCount,
  requestPermission,
  requiresPermission,
  resolvePermission,
} from '../../src/composer/permissions.js';
import type { ProviderConfig } from '../../src/config.js';
import type { RunStore } from '../../src/core/store.js';

const detCfg: ProviderConfig = {
  mode: 'deterministic_fallback',
  baseUrl: 'https://llm.example.test/v1',
  model: 'test-model',
  fastModel: 'test-model',
  strongModel: 'test-model',
  timeoutMs: 5000,
  maxCallsPerScan: 2,
};

function fakeStore(): RunStore {
  return { list: () => [], get: () => undefined, save: () => {}, remove: () => false, clear: () => 0 } as unknown as RunStore;
}

test('permissions: mutating tools require prompt, allow/always/deny resolve cleanly, unknown returns false', async () => {
  const sid = 'sess-perm-test';
  clearSessionPermissions(sid);
  assert.equal(requiresPermission('workspace_run_command'), true);
  assert.equal(requiresPermission('workspace_write_file'), true);
  assert.equal(requiresPermission('gateloom_doctor'), false);
  assert.equal(resolvePermission('nonexistent-id', 'allow'), false);

  // Non-mutating resolves immediately
  assert.equal(
    await requestPermission({ sessionId: sid, tool: 'gateloom_doctor', toolArgs: {}, onRequest: () => {} }),
    'allow'
  );

  // Deny path
  let seenId = '';
  const pDeny = requestPermission({
    sessionId: sid,
    tool: 'workspace_run_command',
    toolArgs: { command: 'echo hi' },
    approvalMode: 'ask',
    onRequest: (ev) => {
      seenId = ev.id;
    },
  });
  assert.ok(pendingPermissionCount() >= 1);
  assert.equal(resolvePermission(seenId, 'deny'), true);
  assert.equal(await pDeny, 'deny');

  // Always allow caches for session
  let alwaysId = '';
  const pAlways = requestPermission({
    sessionId: sid,
    tool: 'workspace_write_file',
    toolArgs: { filePath: '/tmp/a' },
    approvalMode: 'ask',
    onRequest: (ev) => {
      alwaysId = ev.id;
    },
  });
  assert.equal(resolvePermission(alwaysId, 'always'), true);
  assert.equal(await pAlways, 'always');
  assert.equal(isAlwaysAllowed(sid, 'workspace_write_file'), true);

  // Subsequent call resolves immediately without emitting prompt
  let prompted = false;
  assert.equal(
    await requestPermission({
      sessionId: sid,
      tool: 'workspace_write_file',
      toolArgs: { filePath: '/tmp/b' },
      onRequest: () => {
        prompted = true;
      },
    }),
    'allow'
  );
  assert.equal(prompted, false);

  // Abort denies safely
  const ac = new AbortController();
  const pAbort = requestPermission({
    sessionId: sid,
    tool: 'workspace_run_command',
    toolArgs: {},
    approvalMode: 'ask',
    signal: ac.signal,
    onRequest: () => {},
  });
  ac.abort();
  assert.equal(await pAbort, 'deny');
  clearSessionPermissions(sid);
});

test('compactHistory leaves small history untouched and summarizes older turns when over budget', () => {
  const small = [
    { role: 'user' as const, content: 'hi' },
    { role: 'assistant' as const, content: 'hello' },
  ];
  const r1 = compactHistory(small, 1000, 4);
  assert.equal(r1.compactedCount, 0);
  assert.equal(r1.messages.length, 2);

  const big = Array.from({ length: 12 }, (_, i) => ({
    role: (i % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
    content: `turn ${i}: ${'x'.repeat(80)}`,
  }));
  const r2 = compactHistory(big, 400, 4);
  assert.equal(r2.compactedCount, 8);
  assert.equal(r2.messages.length, 5); // 1 summary system + 4 recent verbatim
  assert.equal(r2.messages[0].role, 'system');
  assert.match(r2.messages[0].content, /auto-compacted/);
  assert.match(r2.messages[4].content, /turn 11/);
});

test('workspace_run_command streams stdout chunks live via onOutput', async () => {
  const chunks: string[] = [];
  const res = await execAgentTool(
    'workspace_run_command',
    { command: 'printf "line1\\nline2\\n"' },
    {
      store: fakeStore(),
      providerConfig: detCfg,
      localPathsAllowed: true,
      onOutput: (c) => chunks.push(c),
    }
  );
  assert.match(chunks.join(''), /line1/);
  assert.match(chunks.join(''), /line2/);
  assert.match(res.summary, /exit 0:/);
});
