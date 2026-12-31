import assert from 'node:assert/strict';
import test from 'node:test';
import { runComposerAgentLoop, type AgentStreamEvent } from '../../src/composer/agentLoop.js';
import { RunStore } from '../../src/core/store.js';

const MOCK_PROVIDER = {
  mode: 'live_llm' as const,
  baseUrl: 'https://mock.local',
  apiKey: 'test',
  model: 'mock',
  fastModel: 'mock',
  strongModel: 'mock',
  timeoutMs: 10000,
  maxCallsPerScan: 10,
};

test('mixed batch runs read/scan tools in parallel while serializing write/steps tools', async () => {
  const originalFetch = globalThis.fetch;
  let round = 0;
  let parallelActive = 0;
  let maxParallelActive = 0;
  let serialActive = 0;
  let maxSerialActive = 0;

  globalThis.fetch = (async () => {
    round += 1;
    if (round === 1) {
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: '',
                tool_calls: [
                  { id: 'r1', type: 'function', function: { name: 'gateloom_doctor', arguments: '{}' } },
                  { id: 'w1', type: 'function', function: { name: 'workspace_write_file', arguments: '{"filePath":"/tmp/a.ts","content":"1"}' } },
                  { id: 'r2', type: 'function', function: { name: 'gateloom_list_scans', arguments: '{}' } },
                  { id: 'w2', type: 'function', function: { name: 'workspace_write_file', arguments: '{"filePath":"/tmp/b.ts","content":"2"}' } },
                  { id: 's1', type: 'function', function: { name: 'gateloom_update_steps', arguments: '{"steps":[{"title":"Step 1","status":"done"}]}' } },
                ],
              },
            },
          ],
          usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: 'root = Stack([])' } }],
        usage: { prompt_tokens: 5, completion_tokens: 5, total_tokens: 10 },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const events: AgentStreamEvent[] = [];
    const res = await runComposerAgentLoop('mixed batch test', {
      store: new RunStore(),
      providerConfig: MOCK_PROVIDER,
      onEvent: (ev) => events.push(ev),
      toolExecutor: async (name) => {
        if (name === 'workspace_write_file') {
          serialActive += 1;
          maxSerialActive = Math.max(maxSerialActive, serialActive);
          await new Promise((r) => setTimeout(r, 20));
          serialActive -= 1;
          return { output: { ok: true }, summary: 'wrote file' };
        }
        parallelActive += 1;
        maxParallelActive = Math.max(maxParallelActive, parallelActive);
        await new Promise((r) => setTimeout(r, 30));
        parallelActive -= 1;
        return { output: { ok: true }, summary: `ran ${name}` };
      },
    });
    assert.ok(res);
    assert.equal(maxParallelActive, 2, 'independent read/scan tools must overlap in parallel');
    assert.equal(maxSerialActive, 1, 'workspace_write_file must stay serialized');
    assert.deepEqual(
      res.toolCalls.map((c) => c.id),
      ['r1', 'w1', 'r2', 'w2', 's1'],
      'toolCalls order must match original tool_calls order',
    );
    assert.ok(events.some((e) => e.type === 'steps'), 'gateloom_update_steps must emit steps event');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('nested fan-out runs 3 subagents in parallel and each subagent runs 3 tools in parallel', async () => {
  const originalFetch = globalThis.fetch;
  let activeSubagents = 0;
  let maxActiveSubagents = 0;
  let activeGlobalTools = 0;
  let maxActiveGlobalTools = 0;
  const activeToolsBySub = new Map<string, number>();
  const maxToolsBySub = new Map<string, number>();

  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as {
      messages?: Array<{ role: string; content?: string | null }>;
    };
    const isSubagent = (body.messages?.[0]?.content ?? '').includes('delegated subagent');
    const hasToolResults = (body.messages ?? []).some((m) => m.role === 'tool');

    if (!isSubagent && !hasToolResults) {
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: '',
                tool_calls: [
                  {
                    id: 'spawn-1',
                    type: 'function',
                    function: {
                      name: 'gateloom_spawn_subagents',
                      arguments: JSON.stringify({
                        tasks: [
                          { role: 'CI Auditor', task: 'audit-ci' },
                          { role: 'Supply Chain', task: 'audit-pkg' },
                          { role: 'Runtime Probe', task: 'audit-rt' },
                        ],
                      }),
                    },
                  },
                ],
              },
            },
          ],
          usage: { prompt_tokens: 20, completion_tokens: 15, total_tokens: 35 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }

    if (isSubagent && !hasToolResults) {
      const task = body.messages?.find((m) => m.role === 'user')?.content ?? 'sub';
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: '',
                tool_calls: [
                  { id: `${task}-t1`, type: 'function', function: { name: 'gateloom_doctor', arguments: JSON.stringify({ sub: task }) } },
                  { id: `${task}-t2`, type: 'function', function: { name: 'gateloom_list_scans', arguments: JSON.stringify({ sub: task }) } },
                  { id: `${task}-t3`, type: 'function', function: { name: 'gateloom_github_list_repos', arguments: JSON.stringify({ sub: task }) } },
                ],
              },
            },
          ],
          usage: { prompt_tokens: 15, completion_tokens: 10, total_tokens: 25 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }

    return new Response(
      JSON.stringify({
        choices: [{ message: { content: isSubagent ? 'Subagent audit complete.' : 'root = Stack([])' } }],
        usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const events: AgentStreamEvent[] = [];
    const res = await runComposerAgentLoop('run nested parallel swarm', {
      store: new RunStore(),
      providerConfig: MOCK_PROVIDER,
      onEvent: (ev) => {
        events.push(ev);
        if (ev.type === 'subagent_start') {
          activeSubagents += 1;
          maxActiveSubagents = Math.max(maxActiveSubagents, activeSubagents);
        } else if (ev.type === 'subagent_done') {
          activeSubagents -= 1;
        }
      },
      toolExecutor: async (name, args) => {
        const sub = String(args.sub ?? 'main');
        activeGlobalTools += 1;
        maxActiveGlobalTools = Math.max(maxActiveGlobalTools, activeGlobalTools);
        const cur = (activeToolsBySub.get(sub) ?? 0) + 1;
        activeToolsBySub.set(sub, cur);
        maxToolsBySub.set(sub, Math.max(maxToolsBySub.get(sub) ?? 0, cur));
        await new Promise((r) => setTimeout(r, 35));
        activeToolsBySub.set(sub, (activeToolsBySub.get(sub) ?? 1) - 1);
        activeGlobalTools -= 1;
        return { output: { name, sub }, summary: `${sub}:${name}` };
      },
    });
    assert.ok(res);
    assert.equal(maxActiveSubagents, 3, 'all 3 subagents must run concurrently');
    assert.equal(maxToolsBySub.get('audit-ci'), 3, 'CI Auditor must run 3 tools in parallel');
    assert.equal(maxToolsBySub.get('audit-pkg'), 3, 'Supply Chain must run 3 tools in parallel');
    assert.equal(maxToolsBySub.get('audit-rt'), 3, 'Runtime Probe must run 3 tools in parallel');
    assert.ok(maxActiveGlobalTools >= 6, `expected high concurrent tool overlap across subagents, got ${maxActiveGlobalTools}`);
    assert.equal(events.filter((e) => e.type === 'subagent_done').length, 3);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
