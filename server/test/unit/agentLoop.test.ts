import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runComposerAgentLoop } from '../../src/composer/agentLoop.js';
import { executeComposerMessage } from '../../src/composer/service.js';
import type { ProviderConfig } from '../../src/config.js';
import type { RunStore } from '../../src/core/store.js';

function fakeStore(): RunStore {
  return {
    list: () => [],
    get: () => undefined,
    save: () => {},
    remove: () => false,
    clear: () => 0,
  } as unknown as RunStore;
}

const liveCfg: ProviderConfig = {
  mode: 'live_llm',
  baseUrl: 'https://llm.example.test/v1',
  apiKey: 'sk-test-only',
  model: 'test-model',
  fastModel: 'test-model',
  strongModel: 'test-model',
  timeoutMs: 5000,
  maxCallsPerScan: 2,
};

const detCfg: ProviderConfig = {
  ...liveCfg,
  mode: 'deterministic_fallback',
  apiKey: undefined,
};

test('runComposerAgentLoop executes real tool calls across rounds and handles tool errors', async () => {
  const originalFetch = globalThis.fetch;
  let round = 0;
  let seenToolContent = '';
  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    round += 1;
    const body = JSON.parse(String(init?.body ?? '{}')) as {
      tools?: unknown[];
      messages: Array<{ role: string; content?: string | null }>;
    };
    assert.ok(Array.isArray(body.tools) && body.tools.length >= 8, 'tool schemas sent');
    if (round === 1) {
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                role: 'assistant',
                content: null,
                tool_calls: [
                  { id: 'tc1', type: 'function', function: { name: 'gateloom_doctor', arguments: '{}' } },
                  { id: 'tc2', type: 'function', function: { name: 'gateloom_list_scans', arguments: '{}' } },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    const toolMsgs = body.messages.filter((m) => m.role === 'tool');
    seenToolContent = toolMsgs.map((m) => m.content ?? '').join('\n');
    return new Response(
      JSON.stringify({
        choices: [{ message: { role: 'assistant', content: 'Runtime is healthy and there are 0 saved scans.' } }],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const res = await runComposerAgentLoop('Check status and list scans', { store: fakeStore(), providerConfig: liveCfg });
    assert.ok(res);
    assert.equal(res.toolCalls.length, 2);
    assert.equal(res.toolCalls[0].name, 'gateloom_doctor');
    assert.equal(res.toolCalls[0].ok, true);
    assert.equal(res.toolCalls[1].name, 'gateloom_list_scans');
    assert.equal(res.toolCalls[1].ok, true);
    assert.match(seenToolContent, /"node":/);
    assert.match(res.reply, /healthy/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('runComposerAgentLoop returns null in deterministic mode and on HTTP error', async () => {
  assert.equal(
    await runComposerAgentLoop('hi', { store: fakeStore(), providerConfig: detCfg }),
    null
  );
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response('boom', { status: 500 })) as typeof fetch;
  try {
    assert.equal(
      await runComposerAgentLoop('hi', { store: fakeStore(), providerConfig: liveCfg }),
      null
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('agent loop sends Nano Omni thinking controls and uses its selected model context window', async () => {
  const originalFetch = globalThis.fetch;
  let requestBody: Record<string, unknown> | undefined;
  let contextWindow: number | undefined;
  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    requestBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'Done.' } }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
  try {
    const result = await runComposerAgentLoop('Check context wiring', {
      store: fakeStore(),
      providerConfig: {
        ...liveCfg,
        model: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning',
        reasoningEffort: 'high',
        reasoningControl: 'thinking_toggle',
        contextWindowTokens: 262_144,
      },
      onEvent: (event) => {
        if (event.type === 'context') contextWindow = event.snapshot.contextWindowTokens;
      },
    });
    assert.equal(result?.reply, 'Done.');
    assert.deepEqual(requestBody?.chat_template_kwargs, { enable_thinking: true });
    assert.equal(requestBody?.thinking_token_budget, 2_048);
    assert.equal(contextWindow, 262_144);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('executeComposerMessage greeting never returns "I understood that as unknown"', async () => {
  const res = await executeComposerMessage('hi', { store: fakeStore(), providerConfig: detCfg });
  assert.doesNotMatch(res.reply, /I understood that as/i);
  assert.doesNotMatch(res.reply, /"unknown"/i);
  assert.match(res.reply, /Connect an LLM provider/i);
});

test('runComposerAgentLoop streams reasoning, tool_start/tool_done, text, usage, and retries invalid tool JSON', async () => {
  const originalFetch = globalThis.fetch;
  let round = 0;
  let sawInvalidJsonError = false;
  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    round += 1;
    const body = JSON.parse(String(init?.body ?? '{}')) as {
      stream?: boolean;
      messages: Array<{ role: string; content?: string | null }>;
    };
    assert.equal(body.stream, true);
    if (round === 1) {
      const sse = [
        'data: {"choices":[{"delta":{"reasoning_content":"Checking..."}}]}',
        'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"t1","function":{"name":"gateloom_doctor","arguments":"{bad-json"}}]}}]}',
        'data: {"usage":{"prompt_tokens":10,"completion_tokens":5,"total_tokens":15}}',
        'data: [DONE]',
        '',
      ].join('\n\n');
      return new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } });
    }
    sawInvalidJsonError = body.messages.some(
      (m) => m.role === 'tool' && (m.content ?? '').includes('Invalid tool arguments JSON')
    );
    const sse = [
      'data: {"choices":[{"delta":{"content":"All fixed."}}]}',
      'data: {"usage":{"prompt_tokens":20,"completion_tokens":4,"total_tokens":24}}',
      'data: [DONE]',
      '',
    ].join('\n\n');
    return new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }) as typeof fetch;

  const events: string[] = [];
  try {
    const res = await runComposerAgentLoop('Check doctor', {
      store: fakeStore(),
      providerConfig: liveCfg,
      history: [{ role: 'user', content: 'earlier message' }],
      onEvent: (ev) => events.push(ev.type),
    });
    assert.ok(res);
    assert.equal(sawInvalidJsonError, true);
    assert.equal(res.reasoning, 'Checking...');
    assert.equal(res.reply, 'All fixed.');
    assert.equal(res.usage.steps, 2);
    assert.equal(res.usage.totalTokens, 39);
    assert.ok(events.includes('reasoning'));
    assert.ok(events.includes('tool_done'));
    assert.ok(events.includes('text'));
    assert.ok(events.includes('usage'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('agent context telemetry uses the request model window and compacts before the first oversized request', async () => {
  const originalFetch = globalThis.fetch;
  const order: string[] = [];
  const contextSnapshots: Array<{
    sessionId?: string;
    model: string;
    contextWindowTokens: number;
    estimatedPromptTokens: number;
    providerPromptTokens?: number;
    status: string;
  }> = [];
  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    order.push('provider-request');
    const body = JSON.parse(String(init?.body ?? '{}')) as { tools?: unknown[] };
    if (body.tools) {
      return new Response(
        JSON.stringify({
          choices: [{ message: { role: 'assistant', content: 'Context handled.' } }],
          usage: { prompt_tokens: 7_200, completion_tokens: 20, total_tokens: 7_220 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    return new Response(
      JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'summary' } }] }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const res = await runComposerAgentLoop('Continue the review', {
      store: fakeStore(),
      sessionId: 'session-context-test',
      providerConfig: { ...liveCfg, contextWindowTokens: 16_000 },
      history: Array.from({ length: 12 }, (_, i) => ({
        role: (i % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
        content: `turn-${i} `.repeat(1_200),
      })),
      compaction: { keepTokens: 500 },
      onEvent: (event) => {
        if (event.type === 'compaction_started') order.push('compaction-started');
        if (event.type === 'context') contextSnapshots.push(event.snapshot);
      },
    });

    assert.ok(res);
    assert.ok(order.indexOf('compaction-started') >= 0);
    assert.ok(order.indexOf('compaction-started') < order.indexOf('provider-request'));
    assert.ok(contextSnapshots.length >= 2);
    assert.equal(contextSnapshots.at(-1)?.sessionId, 'session-context-test');
    assert.equal(contextSnapshots.at(-1)?.model, 'test-model');
    assert.equal(contextSnapshots.at(-1)?.contextWindowTokens, 16_000);
    assert.equal(contextSnapshots.at(-1)?.providerPromptTokens, 7_200);
    assert.equal(contextSnapshots.at(-1)?.status, 'measured');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('no-op manual compaction emits a terminal event so session state cannot stay running', async () => {
  const events: string[] = [];
  const result = await runComposerAgentLoop('/compact', {
    store: fakeStore(),
    sessionId: 'session-noop-compact',
    providerConfig: liveCfg,
    onEvent: (event) => events.push(event.type),
  });
  assert.ok(result);
  assert.deepEqual(events.filter((type) => type.startsWith('compaction_')), ['compaction_started', 'compaction_ended']);
});

test('workspace_read_file blocks .env files and enforces localPathsAllowed', async () => {
  const { execAgentTool } = await import('../../src/composer/agentTools.js');
  await assert.rejects(
    execAgentTool('workspace_read_file', { filePath: '/tmp/foo.txt' }, { store: fakeStore(), providerConfig: detCfg, localPathsAllowed: false }),
    /disabled on this server/
  );
  await assert.rejects(
    execAgentTool('workspace_read_file', { filePath: '/tmp/.env' }, { store: fakeStore(), providerConfig: detCfg, localPathsAllowed: true }),
    /secret-sensitive/
  );
});
