export type DefaultWorkspace = 'github' | 'mine' | 'local' | 'paste';

export interface GateLoomSettings {
  profileName: string;
  defaultWorkspace: DefaultWorkspace;
  providerPreset: string;
  baseUrl: string;
  model: string;
  fastModel: string;
  strongModel: string;
}

export interface ProviderPreset {
  id: string;
  label: string;
  baseUrl: string;
  hint: string;
}

export const PROVIDER_PRESETS: ProviderPreset[] = [
  { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', hint: 'OpenAI API models.' },
  { id: 'openrouter', label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', hint: 'One key, many providers.' },
  { id: 'groq', label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', hint: 'Fast inference endpoints.' },
  { id: 'together', label: 'Together AI', baseUrl: 'https://api.together.xyz/v1', hint: 'Open-weight model hosting.' },
  { id: 'azure', label: 'Azure OpenAI', baseUrl: '', hint: 'Paste your Azure resource endpoint (…/openai/deployments/… style URLs vary — use your deployment base).' },
  { id: 'ollama', label: 'Ollama (local)', baseUrl: 'http://localhost:11434', hint: 'Runs on your machine; usually no API key needed.' },
  { id: 'custom', label: 'Custom (OpenAI-compatible)', baseUrl: '', hint: 'Any endpoint speaking /chat/completions + /models.' },
];

export const DEFAULT_SETTINGS: GateLoomSettings = {
  profileName: '',
  defaultWorkspace: 'github',
  providerPreset: 'openai',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  fastModel: '',
  strongModel: '',
};

const SETTINGS_KEY = 'gateloom.settings.v1';
const API_KEY_KEY = 'gateloom-llm-key';

export function loadSettings(): GateLoomSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<GateLoomSettings>) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GateLoomSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadApiKey(): string {
  return sessionStorage.getItem(API_KEY_KEY) ?? '';
}

export function saveApiKey(key: string): void {
  if (key.trim()) sessionStorage.setItem(API_KEY_KEY, key.trim());
  else sessionStorage.removeItem(API_KEY_KEY);
}

export function clearSavedSettings(): void {
  localStorage.removeItem(SETTINGS_KEY);
  sessionStorage.removeItem(API_KEY_KEY);
}

export interface LlmOverride {
  baseUrl: string;
  model: string;
  fastModel?: string;
  strongModel?: string;
  apiKey?: string;
}

export type Effort = 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';

export const EFFORTS: Effort[] = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

/**
 * Builds the per-scan provider override sent to the server (never persisted server-side).
 * Effort selects which configured model slot leads: minimal/low → fast,
 * medium → model, high/xhigh/max → strong (falling back to model when unset).
 */
export function buildLlmOverride(
  settings: GateLoomSettings,
  apiKey: string,
  effort: Effort = 'medium'
): LlmOverride | undefined {
  const key = apiKey.trim();
  const configured = key.length > 0 || settings.baseUrl.trim().length > 0;
  if (!configured) return undefined;
  const base = settings.model.trim() || 'gpt-4o-mini';
  const fast = settings.fastModel.trim() || base;
  const strong = settings.strongModel.trim() || base;
  const model =
    effort === 'minimal' || effort === 'low' ? fast : effort === 'medium' ? base : strong;
  return {
    baseUrl: settings.baseUrl.trim(),
    model,
    fastModel: fast,
    strongModel: strong,
    apiKey: key || undefined,
  };
}
