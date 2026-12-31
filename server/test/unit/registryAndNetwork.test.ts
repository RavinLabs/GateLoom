import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ToolRegistry } from '../../src/tools/registry.js';
import { createOpenAiCompatibleProvider } from '../../src/providers/index.js';
import { resolveProviderConfig } from '../../src/config.js';
import { discoverModels, LlmDiscoveryError } from '../../src/llm/llmDiscovery.js';
import { listPullRequests } from '../../src/github/githubOpsApi.js';
import { GitHubApiError } from '../../src/github/githubApi.js';

test('ToolRegistry: register/get/has/names and duplicate/unknown errors', async () => {
  const registry = new ToolRegistry();
  registry.register({ name: 'echo', description: 'echoes', execute: async (input: string) => input.toUpperCase() });
  assert.equal(registry.has('echo'), true);
  assert.equal(registry.has('nope'), false);
  assert.deepEqual(registry.names(), ['echo']);
  assert.equal(await registry.get<string, string>('echo').execute('hi'), 'HI');
  assert.throws(
    () => registry.register({ name: 'echo', description: 'dup', execute: async () => '' }),
    /already registered/
  );
  assert.throws(() => registry.get('missing'), /Unknown tool "missing"/);
});

test('provider returns null when fetch throws (network failure falls back)', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error('socket hang up');
  }) as typeof fetch;
  try {
    const provider = createOpenAiCompatibleProvider(resolveProviderConfig({ LLM_API_KEY: 'k' }), 'advisor');
    assert.equal(await provider.complete({ task: 'advisor', system: 's', user: 'u' }), null);
  } finally {
    globalThis.fetch = original;
  }
});

test('discoverModels falls back to Ollama /api/tags when /models has no usableshape', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.endsWith('/v1/models')) return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
    if (url.endsWith('/api/tags')) {
      return new Response(JSON.stringify({ models: [{ name: 'llama3.2' }, { name: 'qwen2.5' }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response('{}', { status: 404 });
  }) as typeof fetch;
  try {
    const models = await discoverModels('http://localhost:11434');
    assert.deepEqual(models.map((m) => m.id), ['llama3.2', 'qwen2.5']);
  } finally {
    globalThis.fetch = original;
  }
});

test('discoverModels throws LlmDiscoveryError when no endpoint responds', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => new Response('{}', { status: 404 })) as typeof fetch;
  try {
    await assert.rejects(discoverModels('https://provider.test/v1'), LlmDiscoveryError);
  } finally {
    globalThis.fetch = original;
  }
});

test('githubOpsApi maps HTTP statuses to GitHubApiError with status preserved', async () => {
  const original = globalThis.fetch;
  try {
    for (const status of [401, 403, 404, 500]) {
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ message: 'x' }), { status, headers: { 'content-type': 'application/json' } })) as typeof fetch;
      await assert.rejects(listPullRequests('tok', 'o/r'), (err: unknown) => {
        assert.ok(err instanceof GitHubApiError);
        assert.equal((err as GitHubApiError).status, status);
        return true;
      });
    }
  } finally {
    globalThis.fetch = original;
  }
});
