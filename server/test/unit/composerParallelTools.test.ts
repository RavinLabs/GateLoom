import assert from 'node:assert/strict';
import test from 'node:test';
import { runComposerAgentLoop } from '../../src/composer/agentLoop.js';
import { RunStore } from '../../src/core/store.js';

test('runComposerAgentLoop runs independent tools in parallel and preserves result ordering', async () => {
  const originalFetch = globalThis.fetch;
  let round = 0;
  let capturedToolMessages: Array<{ role: string; tool_call_id?: string }> = [];
  let active = 0;
  let maxActive = 0;

  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    round += 1;
    if (round === 1) {
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: '',
                tool_calls: [
                  { id: 't1', type: 'function', function: { name: 'gateloom_doctor', arguments: '{}' } },
                  { id: 't2', type: 'function', function: { name: 'gateloom_list_scans', arguments: '{}' } },
                  { id: 't3', type: 'function', function: { name: 'gateloom_github_list_repos', arguments: '{}' } },
                ],
              },
            },
          ],
          usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    const body = JSON.parse(String(init?.body ?? '{}')) as { messages?: Array<{ role: string; tool_call_id?: string }> };
    capturedToolMessages = (body.messages ?? []).filter((m) => m.role === 'tool');
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: 'root = Stack([])' } }],
        usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const res = await runComposerAgentLoop('run 3 tools concurrently', {
      store: new RunStore(),
      providerConfig: {
        mode: 'live_llm',
        baseUrl: 'https://mock.local',
        apiKey: 'test',
        model: 'mock',
        fastModel: 'mock',
        strongModel: 'mock',
        timeoutMs: 10000,
        maxCallsPerScan: 10,
      },
      toolExecutor: async (name) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        const delay = name === 'gateloom_doctor' ? 40 : name === 'gateloom_list_scans' ? 10 : 25;
        await new Promise((r) => setTimeout(r, delay));
        active -= 1;
        return { output: { name }, summary: `ran ${name}` };
      },
    });
    assert.ok(res);
    assert.equal(maxActive, 3, 'expected all 3 independent tool calls to overlap concurrently');
    assert.deepEqual(
      res.toolCalls.map((c) => c.id),
      ['t1', 't2', 't3'],
    );
    assert.deepEqual(
      capturedToolMessages.map((m) => m.tool_call_id),
      ['t1', 't2', 't3'],
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
