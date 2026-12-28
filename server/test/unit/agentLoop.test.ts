import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runComposerAgentLoop } from '../../src/composer/agentLoop.js';
import { executeComposerMessage } from '../../src/composer/service.js';
import type { ProviderConfig } from '../../src/config.js';
import type { RunStore } from '../../src/store.js';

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

test('executeComposerMessage greeting never returns "I understood that as unknown"', async () => {
  const res = await executeComposerMessage('hi', { store: fakeStore(), providerConfig: detCfg });
  assert.doesNotMatch(res.reply, /I understood that as/i);
  assert.doesNotMatch(res.reply, /"unknown"/i);
  assert.match(res.reply, /Connect an LLM provider/i);
});
