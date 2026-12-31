import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildLlmOverride,
  clearSavedSettings,
  loadCachedModelMetadata,
  loadCachedModels,
  loadApiKey,
  loadSettings,
  resolveContextWindow,
  saveApiKey,
  saveCachedModels,
  saveSettings,
  type GateLoomSettings,
} from '../../src/lib/settings.ts';

function stubStorage() {
  const map = new Map<string, string>();
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
    key: () => null,
    length: 0,
  };
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
  Object.defineProperty(globalThis, 'sessionStorage', { value: storage, configurable: true });
}

beforeEach(() => stubStorage());

const base: GateLoomSettings = {
  theme: 'midnight',
  profileName: '',
  defaultWorkspace: 'github',
  providerPreset: 'openai',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  fastModel: '',
  strongModel: '',
};

describe('settings persistence', () => {
  it('defaults when nothing stored', () => {
    const loaded = loadSettings();
    expect(loaded.theme).toBe('midnight');
    expect(loaded.providerPreset).toBe('openai');
  });

  it('round-trips settings and api key separately', () => {
    saveSettings({ ...base, profileName: 'Ada', theme: 'forest' });
    saveApiKey('sk-secret');
    const loaded = loadSettings();
    expect(loaded.profileName).toBe('Ada');
    expect(loaded.theme).toBe('forest');
    expect(loadApiKey()).toBe('sk-secret');
    clearSavedSettings();
    expect(loadApiKey()).toBe('');
    expect(loadSettings().profileName).toBe('');
  });
});

describe('buildLlmOverride effort routing', () => {
  it('routes high effort to the strong model and sends reasoning_effort for reasoning models', () => {
    const out = buildLlmOverride(
      { ...base, model: 'gpt-5', strongModel: 'gpt-5', fastModel: 'gpt-5-mini' },
      'sk-x',
      'high'
    );
    expect(out?.model).toBe('gpt-5');
    expect(out?.reasoningEffort).toBe('high');
    expect(out?.apiKey).toBe('sk-x');
  });

  it('sends no reasoning_effort for non-reasoning models', () => {
    const out = buildLlmOverride({ ...base, model: 'gpt-4o-mini' }, 'sk-x', 'max');
    expect(out?.reasoningEffort).toBeUndefined();
  });

  it('minimal effort routes to the fast slot', () => {
    const out = buildLlmOverride({ ...base, fastModel: 'fast-one' }, '', 'minimal');
    expect(out?.model).toBe('fast-one');
  });

  it('passes the matching model window and honors a per-deployment override', () => {
    expect(buildLlmOverride({ ...base, model: 'gpt-5' }, 'sk-x')?.contextWindowTokens).toBe(400_000);
    const customized = buildLlmOverride({ ...base, model: 'custom-model', contextWindows: { 'custom-model': 96_000 } }, 'sk-x');
    expect(customized?.contextWindowTokens).toBe(96_000);
  });

  it('uses the server model window when the selected model matches the server default', () => {
    const out = buildLlmOverride({ ...base, model: 'custom-server-model' }, 'sk-x', 'medium', {
      model: 'custom-server-model',
      contextWindowTokens: 48_000,
    });
    expect(out?.contextWindowTokens).toBe(48_000);
  });

  it('prefers discovered provider context over the model-family estimate', () => {
    const model = 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning';
    const discovered = { id: model, contextWindowTokens: 196_608, supportedParameters: ['reasoning'] };
    const out = buildLlmOverride({ ...base, model }, 'sk-x', 'medium', undefined, discovered);
    expect(out?.contextWindowTokens).toBe(196_608);
    expect(out?.reasoningControl).toBe('reasoning');
  });

  it('persists discovered metadata per provider URL without persisting an API key', () => {
    const discovered = [{ id: 'm1', contextWindowTokens: 65_536, supportedParameters: ['tools'] }];
    saveCachedModels('https://provider.test/v1/', discovered);
    expect(loadCachedModels('https://provider.test/v1')).toEqual(['m1']);
    expect(loadCachedModelMetadata('https://provider.test/v1').m1.contextWindowTokens).toBe(65_536);
    expect(localStorage.getItem('gateloom.models.v2')).not.toContain('sk-secret');
  });

  it('does not treat an unreported server fallback as a runtime context limit', () => {
    expect(resolveContextWindow({ ...base, model: 'private-model' }, 'private-model', {
      model: 'private-model',
      contextWindowTokens: 128_000,
      source: 'not-reported',
    })).toEqual({ source: 'model-family estimate' });
  });
});
