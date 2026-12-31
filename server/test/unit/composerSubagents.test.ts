import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RunStore } from '../../src/core/store.js';
import { runComposerAgentLoop, type AgentStreamEvent } from '../../src/composer/agentLoop.js';

function makeTempStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gl-subagents-test-'));
  return { dir, store: new RunStore() };
}

function makeFakeFetch(toolArgs: Record<string, unknown>, finalReply: string) {
  const origFetch = globalThis.fetch;
  let callIdx = 0;
  globalThis.fetch = (async () => {
    callIdx += 1;
    if (callIdx === 1) {
      return new Response(
        JSON.stringify({
          usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 },
          choices: [
            {
              message: {
                content: '',
                tool_calls: [
                  {
                    id: 'tc-spawn-1',
                    type: 'function',
                    function: { name: 'gateloom_spawn_subagents', arguments: JSON.stringify(toolArgs) },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    return new Response(
      JSON.stringify({
        usage: { prompt_tokens: 150, completion_tokens: 40, total_tokens: 190 },
        choices: [{ message: { content: finalReply } }],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) as typeof fetch;
  return () => {
    globalThis.fetch = origFetch;
  };
}

const fakeCfg = {
  mode: 'live_llm' as const,
  baseUrl: 'https://fake.llm/v1',
  apiKey: 'test-key',
  model: 'test-model',
  fastModel: 'test-model',
  strongModel: 'test-model',
  timeoutMs: 10000,
  maxCallsPerScan: 4,
};

test('gateloom_spawn_subagents runs children in parallel, streams events, and rolls up usage', async () => {
  const { dir, store } = makeTempStore();
  const restore = makeFakeFetch(
    {
      tasks: [
        { role: 'CI/CD Auditor', task: 'Audit workflows' },
        { role: 'Supply-Chain Scout', task: 'Check chalk tarball' },
        { role: 'Runtime Prober', task: 'Probe headers' },
      ],
    },
    'root = Stack([Heading("Done", 2)])',
  );
  const events: AgentStreamEvent[] = [];
  let active = 0;
  let maxActive = 0;
  try {
    const res = await runComposerAgentLoop('Run full parallel audit', {
      store,
      providerConfig: fakeCfg,
      onEvent: (ev) => events.push(ev),
      subagentRunner: async (task, childDeps) => {
        active += 1;
        if (active > maxActive) maxActive = active;
        childDeps.onEvent?.({ type: 'reasoning', delta: `Working on ${task}` });
        await new Promise((r) => setTimeout(r, 40));
        active -= 1;
        return {
          reply: `Report for ${task}`,
          reasoning: `Working on ${task}`,
          toolCalls: [{ id: 'child-t1', name: 'gateloom_doctor', args: {}, ok: true, durationMs: 5, summary: 'ok' }],
          usage: { promptTokens: 10, completionTokens: 5, reasoningTokens: 2, totalTokens: 15, steps: 1 },
        };
      },
    });
    assert.ok(res);
    assert.equal(maxActive, 3, 'all 3 subagents should run concurrently');
    assert.equal(events.filter((e) => e.type === 'subagent_start').length, 3);
    assert.equal(events.filter((e) => e.type === 'subagent_reasoning').length, 3);
    assert.equal(events.filter((e) => e.type === 'subagent_done' && e.ok).length, 3);
    // Main steps (120 + 190 = 310) + 3 children (3 * 15 = 45) = 355 totalTokens
    assert.equal(res.usage.totalTokens, 355);
    assert.equal(res.usage.steps, 5);
  } finally {
    restore();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('gateloom_spawn_subagents isolates partial child failures cleanly', async () => {
  const { dir, store } = makeTempStore();
  const restore = makeFakeFetch(
    {
      tasks: [
        { role: 'Healthy A', task: 'task-a' },
        { role: 'Failing B', task: 'task-b' },
        { role: 'Healthy C', task: 'task-c' },
      ],
    },
    'root = Stack([Heading("Partial OK", 2)])',
  );
  const events: AgentStreamEvent[] = [];
  try {
    const res = await runComposerAgentLoop('Run audit with one flaky child', {
      store,
      providerConfig: fakeCfg,
      onEvent: (ev) => events.push(ev),
      subagentRunner: async (task) => {
        if (task === 'task-b') throw new Error('network boom');
        return {
          reply: `OK ${task}`,
          reasoning: '',
          toolCalls: [],
          usage: { promptTokens: 5, completionTokens: 5, reasoningTokens: 0, totalTokens: 10, steps: 1 },
        };
      },
    });
    assert.ok(res);
    const done = events.filter((e): e is Extract<AgentStreamEvent, { type: 'subagent_done' }> => e.type === 'subagent_done');
    assert.equal(done.length, 3);
    assert.equal(done.filter((d) => d.ok).length, 2);
    assert.equal(done.filter((d) => !d.ok).length, 1);
    assert.match(res.toolCalls[0]?.summary ?? '', /2\/3 subagent\(s\) completed in parallel/);
  } finally {
    restore();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('gateloom_spawn_subagents blocks recursion at depth >= 1', async () => {
  const { dir, store } = makeTempStore();
  const restore = makeFakeFetch(
    { tasks: [{ role: 'Nested Child', task: 'should be blocked' }] },
    'Completed directly.',
  );
  let childInvoked = false;
  try {
    const res = await runComposerAgentLoop('Try nested spawn', {
      store,
      providerConfig: fakeCfg,
      depth: 1,
      subagentRunner: async () => {
        childInvoked = true;
        return null;
      },
    });
    assert.ok(res);
    assert.equal(childInvoked, false);
    assert.equal(res.toolCalls[0]?.ok, false);
    assert.match(res.toolCalls[0]?.summary ?? '', /recursion denied/i);
  } finally {
    restore();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('gateloom_spawn_subagents propagates AbortSignal to child subagents', async () => {
  const { dir, store } = makeTempStore();
  const restore = makeFakeFetch(
    { tasks: [{ role: 'Slow Worker', task: 'wait for abort' }] },
    'Stopped.',
  );
  const controller = new AbortController();
  let childAborted = false;
  const events: AgentStreamEvent[] = [];
  try {
    const res = await runComposerAgentLoop('Abort test', {
      store,
      providerConfig: fakeCfg,
      signal: controller.signal,
      onEvent: (ev) => events.push(ev),
      subagentRunner: async (_task, childDeps) => {
        setTimeout(() => controller.abort(), 20);
        await new Promise<void>((resolve) => {
          childDeps.signal?.addEventListener('abort', () => {
            childAborted = true;
            resolve();
          });
        });
        return {
          reply: 'Stopped by user.',
          reasoning: '',
          toolCalls: [],
          usage: { promptTokens: 0, completionTokens: 0, reasoningTokens: 0, totalTokens: 0, steps: 0 },
        };
      },
    });
    assert.ok(res);
    assert.equal(childAborted, true);
    const done = events.find((e): e is Extract<AgentStreamEvent, { type: 'subagent_done' }> => e.type === 'subagent_done');
    assert.ok(done);
    assert.equal(done.ok, false);
    assert.match(done.summary, /Stopped/i);
  } finally {
    restore();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('gateloom_spawn_subagents enforces maximum of 6 parallel subagents per call', async () => {
  const { dir, store } = makeTempStore();
  const restore = makeFakeFetch(
    {
      tasks: Array.from({ length: 8 }, (_, i) => ({
        role: `Worker ${i + 1}`,
        task: `task-${i + 1}`,
      })),
    },
    'Capped at 6.',
  );
  const events: AgentStreamEvent[] = [];
  let spawned = 0;
  try {
    const res = await runComposerAgentLoop('Spawn 8 workers', {
      store,
      providerConfig: fakeCfg,
      onEvent: (ev) => events.push(ev),
      subagentRunner: async (task) => {
        spawned += 1;
        return {
          reply: `OK ${task}`,
          reasoning: '',
          toolCalls: [],
          usage: { promptTokens: 1, completionTokens: 1, reasoningTokens: 0, totalTokens: 2, steps: 1 },
        };
      },
    });
    assert.ok(res);
    assert.equal(spawned, 6);
    assert.equal(events.filter((e) => e.type === 'subagent_start').length, 6);
    assert.match(res.toolCalls[0]?.summary ?? '', /6\/6 subagent\(s\) completed in parallel/);
  } finally {
    restore();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
