import assert from 'node:assert/strict';
import { test } from 'node:test';
import { discoverModels, LlmDiscoveryError, parseModelsResponse } from '../../src/llmDiscovery.js';

test('parseModelsResponse handles OpenAI-compatible shape', () => {
  const models = parseModelsResponse({ data: [{ id: 'gpt-4o-mini' }, { id: 'gpt-4o' }, { nope: 1 }] });
  assert.deepEqual(models, [{ id: 'gpt-4o-mini' }, { id: 'gpt-4o' }]);
});

test('parseModelsResponse handles Ollama tags shape', () => {
  const models = parseModelsResponse({ models: [{ name: 'llama3.2' }, { name: 'qwen2.5' }] });
  assert.deepEqual(models, [{ id: 'llama3.2' }, { id: 'qwen2.5' }]);
});

test('discoverModels rejects invalid base URLs before any network call', async () => {
  await assert.rejects(discoverModels('not-a-url'), LlmDiscoveryError);
  await assert.rejects(discoverModels('ftp://example.com/v1'), LlmDiscoveryError);
});
