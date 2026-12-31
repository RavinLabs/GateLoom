import { isPrivateOrBlockedHost } from './browser/browserScanner.js';

/**
 * Explicit configuration resolution.
 * Every environment-derived value is resolved and validated here, once.
 * Runtime code reads resolved config objects — no hidden defaults, no env reads scattered in logic.
 */
export interface ServerConfig {
  port: number;
}
export type LlmMode = 'live_llm' | 'deterministic_fallback';
export type ReasoningControl = 'reasoning_effort' | 'reasoning' | 'thinking_toggle';
export interface ProviderConfig {
  mode: LlmMode;
  baseUrl: string;
  apiKey?: string;
  /** Default model for general advisor calls. */
  model: string;
  /** Model for fast advisory explanations (`LLM_MODEL_FAST`, falls back to `model`). */
  fastModel: string;
  /** Model for stronger patch-reasoning calls (`LLM_MODEL_STRONG`, falls back to `model`). */
  strongModel: string;
  timeoutMs: number;
  maxCallsPerScan: number;
  /** OpenAI-compatible reasoning_effort sent when the selected model supports it. */
  reasoningEffort?: string;
  /** Request shape selected from provider model metadata or a documented model adapter. */
  reasoningControl?: ReasoningControl;
  /** Model context window resolved by the UI model catalog for this request, when known. */
  contextWindowTokens?: number;
}
export class ConfigError extends Error {
  readonly code = 'CONFIG_INVALID';
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}
function parsePort(raw: string | undefined): number {
  if (!raw) return 8787;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ConfigError(`Invalid PORT "${raw}": expected an integer between 1 and 65535.`);
  }
  return port;
}
function parsePositiveInt(raw: string | undefined, name: string, fallback: number): number {
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new ConfigError(`Invalid ${name} "${raw}": expected a positive integer.`);
  }
  return value;
}
function parseContextWindow(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 8_000 || value > 10_000_000) {
    throw new ConfigError('Invalid LLM_CONTEXT_WINDOW_TOKENS: expected an integer between 8000 and 10000000.');
  }
  return value;
}
export function resolveServerConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  return { port: parsePort(env.PORT) };
}
export function resolveProviderConfig(env: NodeJS.ProcessEnv = process.env): ProviderConfig {
  const apiKey = env.LLM_API_KEY?.trim() || undefined;
  const baseUrl = (env.LLM_BASE_URL?.trim() || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = env.LLM_MODEL?.trim() || '';
  return {
    mode: apiKey ? 'live_llm' : 'deterministic_fallback',
    baseUrl,
    apiKey,
    model,
    fastModel: env.LLM_MODEL_FAST?.trim() || model,
    strongModel: env.LLM_MODEL_STRONG?.trim() || model,
    contextWindowTokens: parseContextWindow(env.LLM_CONTEXT_WINDOW_TOKENS),
    timeoutMs: parsePositiveInt(env.LLM_TIMEOUT_MS, 'LLM_TIMEOUT_MS', 12000),
    maxCallsPerScan: parsePositiveInt(env.LLM_MAX_CALLS_PER_SCAN, 'LLM_MAX_CALLS_PER_SCAN', 4),
  };
}
/**
 * Per-request provider override from the Settings UI.
 * Values come from the browser for this scan only; nothing is stored server-side.
 */
export function buildProviderConfigOverride(base: ProviderConfig, llm: unknown): ProviderConfig {
  if (!llm || typeof llm !== 'object') return base;
  const body = llm as Record<string, unknown>;
  const baseUrl = typeof body.baseUrl === 'string' && body.baseUrl.trim() ? body.baseUrl.trim() : base.baseUrl;
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new Error('Invalid LLM base URL in settings.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('LLM base URL must start with http:// or https://');
  }
  if (process.env.GATELOOM_REQUIRE_AUTH === '1' && isPrivateOrBlockedHost(parsed.hostname)) {
    throw new Error('Private or loopback LLM base URLs are blocked in SaaS mode (SSRF protection).');
  }
  const apiKey = typeof body.apiKey === 'string' && body.apiKey.trim() ? body.apiKey.trim() : base.apiKey;
  const allowedEfforts = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
  const reasoningEffort =
    typeof body.reasoningEffort === 'string' && allowedEfforts.includes(body.reasoningEffort)
      ? body.reasoningEffort
      : undefined;
  const allowedReasoningControls: ReasoningControl[] = ['reasoning_effort', 'reasoning', 'thinking_toggle'];
  const reasoningControl =
    typeof body.reasoningControl === 'string' && allowedReasoningControls.includes(body.reasoningControl as ReasoningControl)
      ? (body.reasoningControl as ReasoningControl)
      : undefined;
  const model = typeof body.model === 'string' && body.model.trim() ? body.model.trim() : base.model;
  const suppliedContextWindow =
    typeof body.contextWindowTokens === 'number' &&
    Number.isInteger(body.contextWindowTokens) &&
    body.contextWindowTokens >= 8_000 &&
    body.contextWindowTokens <= 10_000_000
      ? body.contextWindowTokens
      : undefined;
  const fastModel = typeof body.fastModel === 'string' && body.fastModel.trim() ? body.fastModel.trim() : model;
  const strongModel = typeof body.strongModel === 'string' && body.strongModel.trim() ? body.strongModel.trim() : model;
  return {
    ...base,
    reasoningEffort,
    reasoningControl,
    baseUrl: baseUrl.replace(/\/$/, ''),
    apiKey,
    model,
    fastModel,
    strongModel,
    contextWindowTokens: suppliedContextWindow ?? (model === base.model ? base.contextWindowTokens : undefined),
    mode:
      apiKey || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
        ? 'live_llm'
        : 'deterministic_fallback',
  };
}
