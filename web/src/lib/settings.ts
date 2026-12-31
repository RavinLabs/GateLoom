import type { DiscoveredModel, ReasoningControl } from '../api/apiTypes.ts';
import { apiReasoningEffort, resolveModelCapability, slotModelForEffort } from './modelCatalog.ts';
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
  /** Optional per-model context limits for providers with custom or restricted deployments. */
  contextWindows?: Record<string, number>;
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
  { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', hint: 'GPT-5, GPT-4.1, o3, o4-mini models.', initials: 'OA', tint: '#10a37f' },
  { id: 'gemini', label: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', hint: 'Gemini 2.5 Pro/Flash via Google AI Studio OpenAI-compatible API.', initials: 'GM', tint: '#4285f4' },
  { id: 'anthropic', label: 'Anthropic Claude', baseUrl: 'https://api.anthropic.com/v1', hint: 'Claude Sonnet/Opus via Anthropic OpenAI compatibility layer.', initials: 'CL', tint: '#d97757' },
  { id: 'openrouter', label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', hint: 'One key, hundreds of providers and models.', initials: 'OR', tint: '#6467f2' },
  { id: 'github-models', label: 'GitHub Models', baseUrl: 'https://models.github.ai/inference', hint: 'Models hosted on GitHub with your GitHub PAT.', initials: 'GH', tint: '#e4e4e7' },
  { id: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', hint: 'DeepSeek V3 / R1 chat and reasoning models.', initials: 'DS', tint: '#4d6bfe' },
  { id: 'xai', label: 'xAI (Grok)', baseUrl: 'https://api.x.ai/v1', hint: 'Grok models.', initials: 'XA', tint: '#e7e5e4' },
  { id: 'groq', label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', hint: 'Ultra-fast LPU inference endpoints.', initials: 'GQ', tint: '#f55a3c' },
  { id: 'cerebras', label: 'Cerebras', baseUrl: 'https://api.cerebras.ai/v1', hint: 'High-speed wafer-scale inference.', initials: 'CB', tint: '#f97316' },
  { id: 'sambanova', label: 'SambaNova', baseUrl: 'https://api.sambanova.ai/v1', hint: 'Fast hosted open-weight models.', initials: 'SN', tint: '#ef4444' },
  { id: 'nvidia', label: 'NVIDIA NIM', baseUrl: 'https://integrate.api.nvidia.com/v1', hint: 'NVIDIA hosted NIM open-weight catalog.', initials: 'NV', tint: '#76b900' },
  { id: 'mistral', label: 'Mistral AI', baseUrl: 'https://api.mistral.ai/v1', hint: 'Mistral Large, Codestral & Devstral models.', initials: 'MI', tint: '#ff7000' },
  { id: 'together', label: 'Together AI', baseUrl: 'https://api.together.xyz/v1', hint: 'Open-weight model hosting.', initials: 'TG', tint: '#3b82f6' },
  { id: 'fireworks', label: 'Fireworks AI', baseUrl: 'https://api.fireworks.ai/inference/v1', hint: 'Fast hosted open-weight models.', initials: 'FW', tint: '#eab308' },
  { id: 'cohere', label: 'Cohere', baseUrl: 'https://api.cohere.com/compatibility/v1', hint: 'Command A / R models (OpenAI-compatible).', initials: 'CO', tint: '#ff7759' },
  { id: 'perplexity', label: 'Perplexity', baseUrl: 'https://api.perplexity.ai/v1', hint: 'Sonar web-grounded models (key required).', initials: 'PX', tint: '#22d3ee' },
  { id: 'huggingface', label: 'Hugging Face', baseUrl: 'https://router.huggingface.co/v1', hint: 'Hugging Face Inference Providers router.', initials: 'HF', tint: '#fbbf24' },
  { id: 'deepinfra', label: 'DeepInfra', baseUrl: 'https://api.deepinfra.com/v1/openai', hint: 'Serverless open-weight model inference.', initials: 'DI', tint: '#818cf8' },
  { id: 'nebius', label: 'Nebius AI Studio', baseUrl: 'https://api.studio.nebius.com/v1', hint: 'European GPU cloud open-weight models.', initials: 'NB', tint: '#38bdf8' },
  { id: 'novita', label: 'Novita AI', baseUrl: 'https://api.novita.ai/v3/openai', hint: 'Open-weight chat & coding models.', initials: 'NO', tint: '#a855f7' },
  { id: 'siliconflow', label: 'SiliconFlow', baseUrl: 'https://api.siliconflow.com/v1', hint: 'Fast DeepSeek, Qwen & GLM hosting.', initials: 'SF', tint: '#7c3aed' },
  { id: 'qwen', label: 'Qwen (DashScope)', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', hint: 'Alibaba Cloud DashScope compatible mode.', initials: 'QW', tint: '#6d28d9' },
  { id: 'moonshot', label: 'Moonshot (Kimi)', baseUrl: 'https://api.moonshot.ai/v1', hint: 'Kimi K2 & long-context models.', initials: 'KM', tint: '#60a5fa' },
  { id: 'zhipu', label: 'Z.AI / GLM (Zhipu)', baseUrl: 'https://api.z.ai/api/paas/v4', hint: 'GLM-4 / GLM-4.5 models.', initials: 'GL', tint: '#34d399' },
  { id: 'minimax', label: 'MiniMax', baseUrl: 'https://api.minimax.io/v1', hint: 'MiniMax chat and coding models.', initials: 'MM', tint: '#f43f5e' },
  { id: 'azure', label: 'Azure OpenAI', baseUrl: '', hint: 'Paste your Azure resource endpoint — deployment URLs vary.', initials: 'AZ', tint: '#60a5fa' },
  { id: 'ollama', label: 'Ollama (local)', baseUrl: 'http://localhost:11434', hint: 'Runs on your machine; usually no API key needed.', initials: 'OL', tint: '#d4d4d8' },
  { id: 'lmstudio', label: 'LM Studio (local)', baseUrl: 'http://localhost:1234/v1', hint: 'Local server on your machine; usually no API key needed.', initials: 'LM', tint: '#a3a3a3' },
  { id: 'vllm', label: 'vLLM (local)', baseUrl: 'http://localhost:8000/v1', hint: 'Self-hosted vLLM OpenAI-compatible server.', initials: 'VL', tint: '#94a3b8' },
  { id: 'llamacpp', label: 'llama.cpp (local)', baseUrl: 'http://localhost:8080/v1', hint: 'Local llama-server OpenAI-compatible endpoint.', initials: 'LC', tint: '#9ca3af' },
  { id: 'custom', label: 'Custom (OpenAI-compatible)', baseUrl: '', hint: 'Any endpoint speaking /chat/completions + /models.', initials: 'CU', tint: '#71717a' },
];
export const PROVIDER_PRESETS: ProviderPreset[] = PROVIDER_CATALOG;
export const DEFAULT_SETTINGS: GateLoomSettings = {
  theme: 'midnight',
  profileName: '',
  defaultWorkspace: 'github',
  providerPreset: 'openai',
  baseUrl: 'https://api.openai.com/v1',
  model: '',
  fastModel: '',
  strongModel: '',
};
const SETTINGS_KEY = 'gateloom.settings.v1';
const API_KEY_KEY = 'gateloom-llm-key';
const MODELS_CACHE_KEY = 'gateloom.models.v2';
const LEGACY_MODELS_CACHE_KEY = 'gateloom.models.v1';
type CachedModels = Record<string, { models: DiscoveredModel[]; updatedAt: number }>;
function normalizedBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/$/, '');
}
function readModelCache(): CachedModels {
  try {
    const raw = localStorage.getItem(MODELS_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const cache: CachedModels = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (!value || typeof value !== 'object' || !Array.isArray((value as { models?: unknown }).models)) continue;
      const models = (value as { models: unknown[] }).models.filter(
        (model): model is DiscoveredModel => Boolean(model && typeof model === 'object' && typeof (model as DiscoveredModel).id === 'string'),
      );
      cache[key] = { models, updatedAt: Number((value as { updatedAt?: unknown }).updatedAt) || 0 };
    }
    return cache;
  } catch {
    return {};
  }
}
export function loadCachedModels(baseUrl: string): string[] {
  try {
    const key = normalizedBaseUrl(baseUrl);
    const saved = readModelCache()[key]?.models.map((model) => model.id);
    if (saved?.length) return saved;
    const legacy = localStorage.getItem(LEGACY_MODELS_CACHE_KEY);
    const map = legacy ? (JSON.parse(legacy) as Record<string, unknown>) : {};
    return Array.isArray(map[key]) ? map[key].filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}
export function loadCachedModelMetadata(baseUrl: string): Record<string, DiscoveredModel> {
  const saved = readModelCache()[normalizedBaseUrl(baseUrl)]?.models ?? [];
  return Object.fromEntries(saved.map((model) => [model.id, model]));
}
export function saveCachedModels(baseUrl: string, discovered: Array<string | DiscoveredModel>): void {
  try {
    const key = normalizedBaseUrl(baseUrl);
    if (!key) return;
    const map = readModelCache();
    const byId = new Map<string, DiscoveredModel>();
    for (const model of discovered) {
      const normalized = typeof model === 'string' ? { id: model } : model;
      if (normalized.id) byId.set(normalized.id, normalized);
    }
    map[key] = { models: [...byId.values()], updatedAt: Date.now() };
    localStorage.setItem(MODELS_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}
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
  localStorage.removeItem(MODELS_CACHE_KEY);
  localStorage.removeItem(LEGACY_MODELS_CACHE_KEY);
  sessionStorage.removeItem(API_KEY_KEY);
}
export interface LlmOverride {
  baseUrl: string;
  model: string;
  fastModel?: string;
  strongModel?: string;
  apiKey?: string;
  reasoningEffort?: string;
  reasoningControl?: ReasoningControl;
  contextWindowTokens?: number;
}
export type Effort = 'none' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';
export const EFFORTS: Effort[] = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

export function resolveContextWindow(
  settings: GateLoomSettings,
  model: string,
  serverContext?: { model?: string; contextWindowTokens?: number; source?: 'server-configured' | 'not-reported' },
  discovered?: DiscoveredModel,
): { tokens?: number; source: 'per-model override' | 'provider-reported' | 'model catalog' | 'model-family estimate' | 'server setting' | 'fallback' } {
  const configured = settings.contextWindows?.[model];
  if (Number.isInteger(configured) && configured! >= 8_000 && configured! <= 10_000_000) {
    return { tokens: configured, source: 'per-model override' };
  }
  if (
    discovered?.id === model &&
    Number.isInteger(discovered.contextWindowTokens) &&
    discovered.contextWindowTokens! >= 8_000 &&
    discovered.contextWindowTokens! <= 10_000_000
  ) {
    return { tokens: discovered.contextWindowTokens, source: 'provider-reported' };
  }
  if (
    serverContext?.model === model &&
    serverContext.source !== 'not-reported' &&
    Number.isInteger(serverContext.contextWindowTokens) &&
    serverContext.contextWindowTokens! >= 8_000 &&
    serverContext.contextWindowTokens! <= 10_000_000
  ) {
    return { tokens: serverContext.contextWindowTokens, source: 'server setting' };
  }
  const catalog = resolveModelCapability(model, discovered).context;
  if (catalog) return { tokens: catalog, source: 'model catalog' };
  if (model) return { source: 'model-family estimate' };
  return { source: 'fallback' };
}
/**
 * Builds the per-scan provider override sent to the server (never persisted server-side).
 * Effort selects which configured model slot leads: minimal/low → fast,
 * medium → model, high/xhigh/max → strong (falling back to model when unset).
 */
export function buildLlmOverride(
  settings: GateLoomSettings,
  apiKey: string,
  effort: Effort = 'medium',
  serverContext?: { model?: string; contextWindowTokens?: number; source?: 'server-configured' | 'not-reported' },
  discovered?: DiscoveredModel,
): LlmOverride | undefined {
  const key = apiKey.trim();
  const configured = key.length > 0 || settings.baseUrl.trim().length > 0;
  if (!configured) return undefined;
  const base = settings.model.trim();
  const fast = settings.fastModel.trim() || base;
  const strong = settings.strongModel.trim() || base;
  const model = slotModelForEffort(settings, effort);
  if (!model) return undefined;
  const contextWindowTokens = resolveContextWindow(settings, model, serverContext, discovered).tokens;
  const capability = resolveModelCapability(model, discovered);
  return {
    baseUrl: settings.baseUrl.trim(),
    model,
    fastModel: fast,
    strongModel: strong,
    apiKey: key || undefined,
    reasoningEffort: apiReasoningEffort(model, effort, discovered),
    reasoningControl: capability.reasoningControl,
    contextWindowTokens,
  };
}
