import { apiReasoningEffort, slotModelForEffort } from './modelCatalog.ts';

export type DefaultWorkspace = 'github' | 'mine' | 'local' | 'paste';

export type ThemeId = 'midnight' | 'graphite' | 'forest' | 'slate';

export interface GateLoomSettings {
  theme: ThemeId;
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

export interface ProviderPresetFull extends ProviderPreset {
  /** Two-letter tile initials shown in the provider picker. */
  initials: string;
  /** Tile accent color. */
  tint: string;
}

export const PROVIDER_CATALOG: ProviderPresetFull[] = [
  { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', hint: 'OpenAI API models.', initials: 'OA', tint: '#10a37f' },
  { id: 'openrouter', label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', hint: 'One key, many providers and models.', initials: 'OR', tint: '#6467f2' },
  { id: 'groq', label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', hint: 'Fast inference endpoints.', initials: 'GQ', tint: '#f55a3c' },
  { id: 'together', label: 'Together AI', baseUrl: 'https://api.together.xyz/v1', hint: 'Open-weight model hosting.', initials: 'TG', tint: '#3b82f6' },
  { id: 'fireworks', label: 'Fireworks AI', baseUrl: 'https://api.fireworks.ai/inference/v1', hint: 'Hosted open-weight models.', initials: 'FW', tint: '#eab308' },
  { id: 'mistral', label: 'Mistral AI', baseUrl: 'https://api.mistral.ai/v1', hint: 'Mistral chat models.', initials: 'MI', tint: '#ff7000' },
  { id: 'cohere', label: 'Cohere', baseUrl: 'https://api.cohere.com/compatibility/v1', hint: 'Cohere OpenAI-compatible endpoint.', initials: 'CO', tint: '#ff7759' },
  { id: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', hint: 'DeepSeek chat models.', initials: 'DS', tint: '#4d6bfe' },
  { id: 'qwen', label: 'Qwen (DashScope)', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', hint: 'Alibaba Cloud DashScope compatible mode.', initials: 'QW', tint: '#6d28d9' },
  { id: 'xai', label: 'xAI', baseUrl: 'https://api.x.ai/v1', hint: 'Grok models.', initials: 'XA', tint: '#e7e5e4' },
  { id: 'perplexity', label: 'Perplexity', baseUrl: 'https://api.perplexity.ai/v1', hint: 'Perplexity chat completions (key required).', initials: 'PX', tint: '#22d3ee' },
  { id: 'azure', label: 'Azure OpenAI', baseUrl: '', hint: 'Paste your Azure resource endpoint — deployment URLs vary.', initials: 'AZ', tint: '#60a5fa' },
  { id: 'ollama', label: 'Ollama (local)', baseUrl: 'http://localhost:11434', hint: 'Runs on your machine; usually no API key needed.', initials: 'OL', tint: '#d4d4d8' },
  { id: 'lmstudio', label: 'LM Studio (local)', baseUrl: 'http://localhost:1234/v1', hint: 'Local server on your machine; usually no API key needed.', initials: 'LM', tint: '#a3a3a3' },
  { id: 'custom', label: 'Custom (OpenAI-compatible)', baseUrl: '', hint: 'Any endpoint speaking /chat/completions + /models.', initials: 'CU', tint: '#71717a' },
];

export const PROVIDER_PRESETS: ProviderPreset[] = PROVIDER_CATALOG;

export const DEFAULT_SETTINGS: GateLoomSettings = {
  theme: 'midnight',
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
  reasoningEffort?: string;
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
  const model = slotModelForEffort(settings, effort);
  return {
    baseUrl: settings.baseUrl.trim(),
    model,
    fastModel: fast,
    strongModel: strong,
    apiKey: key || undefined,
    reasoningEffort: apiReasoningEffort(model, effort),
  };
}
