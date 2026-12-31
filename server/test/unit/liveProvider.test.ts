import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveProviderConfig } from '../../src/config.js';
import { enrichChainExplanations, createOpenAiCompatibleProvider, type LlmProvider } from '../../src/providers/index.js';
import { parseOwnerRepo } from '../../src/github/githubOpsApi.js';
import { renderScanSummary } from '../../src/cli/commands/render.js';
import { fakeRun } from '../fixtures/runs.js';

function chainFixture() {
  return [
    {
      id: 'CF-001:NPM_TOKEN',
      chainId: 'CF-001' as const,
      severity: 'critical' as const,
      title: 'secret leak',
      whyCrossFileMatters: 'joined',
      explanation: 'orig explanation',
      relatedFindingIds: [],
      links: [],
      status: 'active' as const,
    },
  ];
}

test('OpenAI-compatible provider sends model + reasoning_effort and parses content', async () => {
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), body: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown> });
    return new Response(JSON.stringify({ choices: [{ message: { content: '  advisor note  ' } }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
  try {
    const cfg = resolveProviderConfig({ LLM_API_KEY: 'sk-test', LLM_MODEL: 'gpt-5', LLM_MODEL_STRONG: 'gpt-5' });
    const withEffort = { ...cfg, reasoningEffort: 'high' };
    const provider = createOpenAiCompatibleProvider(withEffort, 'patch');
    const text = await provider.complete({ task: 'patch', system: 's', user: 'u' });
    assert.equal(text, 'advisor note');
    assert.equal(calls.length, 1);
    assert.match(calls[0].url, /\/chat\/completions$/);
    assert.equal(calls[0].body.model, 'gpt-5');
    assert.equal(calls[0].body.reasoning_effort, 'high');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('OpenAI-compatible provider returns null on HTTP failure (caller falls back)', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response('nope', { status: 500 })) as typeof fetch;
  try {
    const provider = createOpenAiCompatibleProvider(resolveProviderConfig({ LLM_API_KEY: 'k' }), 'advisor');
    assert.equal(await provider.complete({ task: 'advisor', system: 's', user: 'u' }), null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('advisor with a live fake provider enriches chains and records a hashed call', async () => {
  const fake: LlmProvider = {
    name: 'fake-test-provider',
    model: 'fake-model-1',
    async complete() {
      return 'Increase priority: rotate the token.';
    },
  };
  const cfg = resolveProviderConfig({ LLM_API_KEY: 'k' });
  const res = await enrichChainExplanations(chainFixture(), cfg, fake);
  assert.equal(res.mode, 'live_llm');
  assert.match(res.chains[0].explanation, /Advisor note: Increase priority/);
  assert.equal(res.call?.provider, 'fake-test-provider');
  assert.equal(res.call?.model, 'fake-model-1');
  assert.match(res.call?.promptHash ?? '', /^[a-f0-9]{64}$/);
  assert.ok((res.call?.responseChars ?? 0) > 0);
});

test('parseOwnerRepo accepts owner/repo and rejects junk with GitHubApiError', () => {
  assert.deepEqual(parseOwnerRepo('owner/repo'), { owner: 'owner', repo: 'repo' });
  assert.throws(() => parseOwnerRepo('justoneword'), /Invalid GitHub repository/);
  assert.throws(() => parseOwnerRepo('a/b/c'), /Invalid GitHub repository/);
});

test('renderScanSummary shows session thread and finding rules', () => {
  const run = fakeRun({
    id: 'render1',
    sessionId: 'sess-render-1',
    findings: [
      {
        id: 'GH-002:x.yml:6', ruleId: 'GH-002', severity: 'critical', filePath: 'x.yml', line: 6,
        snippet: 'permissions: write-all', title: 'write-all demo', description: 'd', status: 'open', remediationHint: 'fix',
      } as never,
    ],
  });
  const text = renderScanSummary(run);
  assert.match(text, /session: sess-render-1/);
  assert.match(text, /GH-002/);
});
