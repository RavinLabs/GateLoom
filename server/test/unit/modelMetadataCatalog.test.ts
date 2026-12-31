import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearLearnedRuntimeLimits,
  enrichDiscoveredModel,
  getLearnedRuntimeLimit,
  inferCatalogProvider,
  parseModelsDevCatalog,
  parseRuntimeContextLimitFromError,
  recordLearnedRuntimeLimit,
} from '../../src/llm/modelMetadataCatalog.js';

test('parseModelsDevCatalog extracts context, output, modalities, tools, and reasoning options', () => {
  const snapshot = parseModelsDevCatalog({
    nvidia: {
      models: {
        'nvidia/nemotron-3.5-super-vl-120b-a12b': {
          id: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
          reasoning: true,
          reasoning_options: [{ type: 'effort', values: ['none', 'low', 'high'] }],
          tool_call: true,
          modalities: { input: ['text', 'image'], output: ['text'] },
          limit: { context: 1_048_576, output: 131_072 },
        },
      },
    },
  });
  assert.equal(snapshot.providerCount, 1);
  const enriched = enrichDiscoveredModel(
    'https://integrate.api.nvidia.com/v1',
    { id: 'nvidia/nemotron-3.5-super-vl-120b-a12b' },
    snapshot,
  );
  assert.equal(enriched.contextWindowTokens, 1_048_576);
  assert.equal(enriched.contextWindowSource, 'catalog');
  assert.equal(enriched.maxOutputTokens, 131_072);
  assert.equal(enriched.reasoning?.enabled, true);
  assert.deepEqual(enriched.reasoning?.supportedEfforts, ['none', 'low', 'high']);
  assert.equal(enriched.reasoningSource, 'catalog');
  assert.equal(enriched.tools, true);
});

test('enrichDiscoveredModel preserves provider-reported metadata over catalog', () => {
  const snapshot = parseModelsDevCatalog({
    openai: {
      models: {
        'gpt-5': {
          id: 'gpt-5',
          reasoning: true,
          limit: { context: 400_000, output: 128_000 },
        },
      },
    },
  });
  const enriched = enrichDiscoveredModel(
    'https://api.openai.com/v1',
    { id: 'gpt-5', contextWindowTokens: 256_000, reasoning: { enabled: true, supportedEfforts: ['low', 'high'] } },
    snapshot,
  );
  assert.equal(enriched.contextWindowTokens, 256_000);
  assert.equal(enriched.contextWindowSource, 'provider-reported');
  assert.equal(enriched.reasoningSource, 'provider-reported');
});

test('parseRuntimeContextLimitFromError and runtime-learned precedence override catalog on silent APIs', () => {
  clearLearnedRuntimeLimits();
  assert.equal(
    parseRuntimeContextLimitFromError("This model's maximum context length is 131,072 tokens."),
    131_072,
  );
  assert.equal(parseRuntimeContextLimitFromError('context window limit of 65536 exceeded'), 65_536);
  assert.equal(parseRuntimeContextLimitFromError('prompt is too long: 140000 tokens > 128000 maximum'), 128_000);
  assert.equal(parseRuntimeContextLimitFromError('invalid api key'), undefined);

  const snapshot = parseModelsDevCatalog({
    nvidia: { models: { 'nvidia/nemotron-3-ultra-550b-a55b': { id: 'nvidia/nemotron-3-ultra-550b-a55b', limit: { context: 1_048_576 } } } },
  });
  recordLearnedRuntimeLimit('https://integrate.api.nvidia.com/v1', 'nvidia/nemotron-3-ultra-550b-a55b', 131_072);
  assert.equal(getLearnedRuntimeLimit('https://integrate.api.nvidia.com/v1/', 'nvidia/nemotron-3-ultra-550b-a55b'), 131_072);

  const enriched = enrichDiscoveredModel(
    'https://integrate.api.nvidia.com/v1',
    { id: 'nvidia/nemotron-3-ultra-550b-a55b' },
    snapshot,
  );
  assert.equal(enriched.contextWindowTokens, 131_072);
  assert.equal(enriched.contextWindowSource, 'runtime-learned');
  clearLearnedRuntimeLimits();
});

test('inferCatalogProvider maps major provider endpoints cleanly', () => {
  assert.equal(inferCatalogProvider('https://integrate.api.nvidia.com/v1'), 'nvidia');
  assert.equal(inferCatalogProvider('https://api.openai.com/v1'), 'openai');
  assert.equal(inferCatalogProvider('https://api.anthropic.com/v1'), 'anthropic');
  assert.equal(inferCatalogProvider('https://generativelanguage.googleapis.com/v1beta/openai'), 'google');
  assert.equal(inferCatalogProvider('https://api.deepseek.com/v1'), 'deepseek');
  assert.equal(inferCatalogProvider('https://api.x.ai/v1'), 'xai');
  assert.equal(inferCatalogProvider('https://openrouter.ai/api/v1'), 'openrouter');
});

test('lookupCatalogEntry strips dated snapshot suffixes like -20250514 to match models.dev', () => {
  const snapshot = parseModelsDevCatalog({
    opencode: {
      models: {
        'claude-sonnet-4': {
          id: 'claude-sonnet-4',
          reasoning: true,
          tool_call: true,
          limit: { context: 200_000, output: 64_000 },
        },
      },
    },
  });
  const enriched = enrichDiscoveredModel(
    'https://api.anthropic.com/v1',
    { id: 'claude-sonnet-4-20250514' },
    snapshot,
  );
  assert.equal(enriched.contextWindowTokens, 200_000);
  assert.equal(enriched.contextWindowSource, 'catalog');
  assert.equal(enriched.maxOutputTokens, 64_000);
  assert.equal(enriched.reasoning?.enabled, true);
  assert.equal(enriched.tools, true);
});
