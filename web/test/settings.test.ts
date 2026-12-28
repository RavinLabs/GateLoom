import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildLlmOverride,
  clearSavedSettings,
  loadApiKey,
  loadSettings,
  saveApiKey,
  saveSettings,
  type GateLoomSettings,
} from '../src/settings.ts';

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
});
