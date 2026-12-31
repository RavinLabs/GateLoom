import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildProviderConfigOverride, resolveProviderConfig, resolveServerConfig, ConfigError } from '../../src/config.js';
import { enrichChainExplanations, createDeterministicProvider } from '../../src/providers/index.js';
import type { CrossFileChain } from '../../src/types.js';

test('resolveProviderConfig defaults to deterministic_fallback without a key', () => {
  const cfg = resolveProviderConfig({});
  assert.equal(cfg.mode, 'deterministic_fallback');
  assert.equal(cfg.model, '');
  assert.equal(cfg.fastModel, '');
  assert.equal(cfg.strongModel, '');
});

test('resolveProviderConfig routes fast/strong models and live mode with a key', () => {
  const cfg = resolveProviderConfig({
    LLM_API_KEY: 'test-key',
    LLM_MODEL: 'base-model',
    LLM_MODEL_FAST: 'fast-model',
    LLM_MODEL_STRONG: 'strong-model',
  });
  assert.equal(cfg.mode, 'live_llm');
  assert.equal(cfg.fastModel, 'fast-model');
  assert.equal(cfg.strongModel, 'strong-model');
});

test('context window settings are validated and applied consistently to request overrides', () => {
  const configured = resolveProviderConfig({ LLM_MODEL: 'custom-model', LLM_CONTEXT_WINDOW_TOKENS: '64000' });
  assert.equal(configured.contextWindowTokens, 64_000);
  assert.throws(() => resolveProviderConfig({ LLM_CONTEXT_WINDOW_TOKENS: '7000' }), ConfigError);
  assert.throws(() => resolveProviderConfig({ LLM_CONTEXT_WINDOW_TOKENS: '10000001' }), ConfigError);

  const base = resolveProviderConfig({ LLM_API_KEY: 'test-key', LLM_MODEL: 'gpt-5', LLM_CONTEXT_WINDOW_TOKENS: '250000' });
  const selectedModel = buildProviderConfigOverride(base, { model: 'deepseek-chat', contextWindowTokens: 96_000 });
  assert.equal(selectedModel.contextWindowTokens, 96_000);
  const invalidWindow = buildProviderConfigOverride(base, { model: 'gpt-5', contextWindowTokens: 7_000 });
  assert.equal(invalidWindow.contextWindowTokens, 250_000);
});

test('resolveServerConfig rejects invalid PORT with a typed ConfigError', () => {
  assert.throws(() => resolveServerConfig({ PORT: 'not-a-port' }), ConfigError);
  assert.equal(resolveServerConfig({ PORT: '9000' }).port, 9000);
  assert.equal(resolveServerConfig({}).port, 8787);
});

test('buildProviderConfigOverride whitelists reasoningEffort and drops anything else', async () => {
  const { buildProviderConfigOverride } = await import('../../src/config.js');
  const base = resolveProviderConfig({ LLM_API_KEY: 'k' });
  const ok = buildProviderConfigOverride(base, { reasoningEffort: 'high' });
  assert.equal(ok.reasoningEffort, 'high');
  const bogus = buildProviderConfigOverride(base, { reasoningEffort: 'inject-everything' });
  assert.equal(bogus.reasoningEffort, undefined);
});

test('advisor in deterministic mode returns chains untouched and records no LLM call', async () => {
  const chains: CrossFileChain[] = [
    {
      id: 'CF-001:API_TOKEN',
      chainId: 'CF-001',
      severity: 'critical',
      title: 't',
      whyCrossFileMatters: 'w',
      explanation: 'orig',
      relatedFindingIds: [],
      links: [],
      status: 'active',
    },
  ];
  const res = await enrichChainExplanations(chains, resolveProviderConfig({}), createDeterministicProvider());
  assert.equal(res.mode, 'deterministic_fallback');
  assert.equal(res.call, null);
  assert.equal(res.chains[0].explanation, 'orig');
});
