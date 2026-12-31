import assert from 'node:assert/strict';
import { test } from 'node:test';
import { discoverModels, LlmDiscoveryError, parseModelsResponse, resolveApiKeyForBaseUrl } from '../../src/llm/llmDiscovery.js';

test('parseModelsResponse handles OpenAI-compatible shape', () => {
  const models = parseModelsResponse({ data: [{ id: 'gpt-4o-mini' }, { id: 'gpt-4o' }, { nope: 1 }] });
  assert.deepEqual(models, [{ id: 'gpt-4o-mini' }, { id: 'gpt-4o' }]);
});

test('parseModelsResponse handles Ollama tags shape', () => {
  const models = parseModelsResponse({ models: [{ name: 'llama3.2' }, { name: 'qwen2.5' }] });
  assert.deepEqual(models, [{ id: 'llama3.2' }, { id: 'qwen2.5' }]);
});

test('parseModelsResponse preserves provider context, modalities, tool support, and reasoning options', () => {
  const [model] = parseModelsResponse({
    data: [{
      id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning',
      context_length: 262_144,
      top_provider: { max_completion_tokens: 16_384 },
      architecture: { input_modalities: ['text', 'image', 'audio', 'video'], output_modalities: ['text'] },
      supported_parameters: ['tools', 'reasoning'],
      reasoning: { supported_efforts: ['low', 'medium', 'high'], mandatory: true, default_enabled: true },
    }],
  });
  assert.equal(model.id, 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning');
  assert.equal(model.contextWindowTokens, 262_144);
  assert.equal(model.maxOutputTokens, 16_384);
  assert.deepEqual(model.inputModalities, ['text', 'image', 'audio', 'video']);
  assert.deepEqual(model.supportedParameters, ['tools', 'reasoning']);
  assert.deepEqual(model.reasoning, { supportedEfforts: ['low', 'medium', 'high'], mandatory: true, defaultEnabled: true });
  assert.equal(model.tools, true);
});

test('parseModelsResponse accepts runtime model length fields from self-hosted endpoints', () => {
  const [model] = parseModelsResponse({ data: [{ id: 'local-model', max_model_len: 32_768 }] });
  assert.equal(model.contextWindowTokens, 32_768);
});

test('discoverModels rejects invalid base URLs before any network call', async () => {
  await assert.rejects(discoverModels('not-a-url'), LlmDiscoveryError);
  await assert.rejects(discoverModels('ftp://example.com/v1'), LlmDiscoveryError);
});

test('discovery only falls back to the server key for the configured provider URL', () => {
  const configured = { baseUrl: 'https://provider.test/v1', apiKey: 'server-secret' };
  assert.equal(resolveApiKeyForBaseUrl('https://provider.test/v1/', undefined, configured), 'server-secret');
  assert.equal(resolveApiKeyForBaseUrl('https://other.test/v1', undefined, configured), undefined);
  assert.equal(resolveApiKeyForBaseUrl('https://other.test/v1', 'user-secret', configured), 'user-secret');
});
