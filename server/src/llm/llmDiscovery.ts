import { isPrivateOrBlockedHost } from '../browser/browserScanner.js';
import { enrichDiscoveredModels, type ContextMetadataSource } from './modelMetadataCatalog.js';

/**
 * LLM provider discovery + connection test.
 * Talks to OpenAI-compatible `/models` endpoints (and Ollama's `/api/tags` shape).
 * Keys are used for the single outbound request only and never stored.
 */
export interface DiscoveredModel {
  id: string;
  contextWindowTokens?: number;
  contextWindowSource?: ContextMetadataSource;
  maxOutputTokens?: number;
  inputModalities?: string[];
  outputModalities?: string[];
  supportedParameters?: string[];
  reasoning?: {
    enabled?: boolean;
    supportedEfforts?: string[];
    mandatory?: boolean;
    defaultEnabled?: boolean;
  };
  reasoningSource?: 'provider-reported' | 'catalog';
  tools?: boolean;
}
export class LlmDiscoveryError extends Error {
  readonly code = 'LLM_DISCOVERY';
  constructor(message: string) {
    super(message);
    this.name = 'LlmDiscoveryError';
  }
}
function validateBaseUrl(raw: string): string {
  const base = raw.trim().replace(/\/$/, '');
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    throw new LlmDiscoveryError(`Invalid provider base URL: ${raw}`);
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new LlmDiscoveryError('Provider base URL must start with http:// or https://');
  }
  if (process.env.GATELOOM_REQUIRE_AUTH === '1' && isPrivateOrBlockedHost(url.hostname)) {
    throw new LlmDiscoveryError('Private or loopback LLM base URLs are blocked in SaaS mode (SSRF protection).');
  }
  return base;
}
/** Use the server's configured credential only for its own endpoint, never a caller-supplied URL. */
export function resolveApiKeyForBaseUrl(
  baseUrl: string,
  requestKey: string | undefined,
  configured?: { baseUrl: string; apiKey?: string },
): string | undefined {
  if (requestKey?.trim()) return requestKey.trim();
  const requested = baseUrl.trim().replace(/\/$/, '');
  return configured && requested === configured.baseUrl.trim().replace(/\/$/, '') ? configured.apiKey : undefined;
}
type JsonRecord = Record<string, unknown>;

function record(value: unknown): JsonRecord | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as JsonRecord)
    : undefined;
}

function positiveInt(...values: unknown[]): number | undefined {
  for (const value of values) {
    const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
    if (Number.isInteger(parsed) && parsed > 0 && parsed <= 10_000_000) return parsed;
  }
  return undefined;
}

function strings(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const found = value.filter((item): item is string => typeof item === 'string' && item.length > 0);
  return found.length > 0 ? found : [];
}

function parseDiscoveredModel(value: unknown, fallbackId?: string): DiscoveredModel | undefined {
  const model = record(value);
  if (!model) return undefined;
  const id = typeof model.id === 'string' ? model.id : fallbackId;
  if (!id) return undefined;

  const topProvider = record(model.top_provider);
  const limits = record(model.limits);
  const architecture = record(model.architecture);
  const modelInfo = record(model.model_info);
  const reasoningInfo = record(model.reasoning);
  const supportedParameters = strings(model.supported_parameters) ?? strings(model.supportedParameters);
  const modality = typeof architecture?.modality === 'string' ? architecture.modality : '';
  const [inputSpec = '', outputSpec = ''] = modality.split('->', 2);
  const parseModalitySpec = (value: string): string[] => value.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  const inputModalities = strings(architecture?.input_modalities) ?? strings(model.input_modalities) ?? (inputSpec ? parseModalitySpec(inputSpec) : undefined);
  const outputModalities = strings(architecture?.output_modalities) ?? strings(model.output_modalities) ?? (outputSpec ? parseModalitySpec(outputSpec) : undefined);
  const efforts = strings(reasoningInfo?.supported_efforts) ?? strings(reasoningInfo?.supportedEfforts);
  const reasoning = reasoningInfo
    ? {
        ...(typeof reasoningInfo.enabled === 'boolean' ? { enabled: reasoningInfo.enabled } : {}),
        ...(efforts ? { supportedEfforts: efforts } : {}),
        ...(typeof reasoningInfo.mandatory === 'boolean' ? { mandatory: reasoningInfo.mandatory } : {}),
        ...(typeof reasoningInfo.default_enabled === 'boolean'
          ? { defaultEnabled: reasoningInfo.default_enabled }
          : typeof reasoningInfo.defaultEnabled === 'boolean'
            ? { defaultEnabled: reasoningInfo.defaultEnabled }
            : {}),
      }
    : typeof model.reasoning === 'boolean'
      ? { enabled: model.reasoning }
      : undefined;
  const tools = typeof model.tools === 'boolean'
    ? model.tools
    : typeof record(model.capabilities)?.tools === 'boolean'
      ? (record(model.capabilities)?.tools as boolean)
      : supportedParameters
        ? supportedParameters.some((parameter) => ['tools', 'tool_choice', 'function_calling', 'functions'].includes(parameter.toLowerCase()))
        : undefined;

  return {
    id,
    ...(positiveInt(
      model.context_length,
      model.context_window,
      model.context_window_tokens,
      model.contextWindowTokens,
      model.max_context_length,
      model.max_model_len,
      model.max_input_tokens,
      topProvider?.context_length,
      limits?.context,
      modelInfo?.context_length,
      modelInfo?.max_position_embeddings,
    ) !== undefined
      ? {
          contextWindowTokens: positiveInt(
            model.context_length,
            model.context_window,
            model.context_window_tokens,
            model.contextWindowTokens,
            model.max_context_length,
            model.max_model_len,
            model.max_input_tokens,
            topProvider?.context_length,
            limits?.context,
            modelInfo?.context_length,
            modelInfo?.max_position_embeddings,
          ),
        }
      : {}),
    ...(positiveInt(model.max_output_tokens, model.max_completion_tokens, topProvider?.max_completion_tokens) !== undefined
      ? { maxOutputTokens: positiveInt(model.max_output_tokens, model.max_completion_tokens, topProvider?.max_completion_tokens) }
      : {}),
    ...(inputModalities ? { inputModalities } : {}),
    ...(outputModalities ? { outputModalities } : {}),
    ...(supportedParameters ? { supportedParameters } : {}),
    ...(reasoning ? { reasoning } : {}),
    ...(tools !== undefined ? { tools } : {}),
  };
}

/** Pure parser for OpenAI-compatible and Ollama response shapes — unit-tested without network. */
export function parseModelsResponse(data: unknown): DiscoveredModel[] {
  const root = record(data);
  if (root && Array.isArray(root.data)) {
    return root.data
      .map((model) => parseDiscoveredModel(model))
      .filter((model): model is DiscoveredModel => model !== undefined);
  }
  if (root && Array.isArray(root.models)) {
    const list = root.models;
    return list
      .map((raw) => {
        const model = record(raw);
        const id = typeof model?.name === 'string' ? model.name : typeof model?.id === 'string' ? model.id : undefined;
        return parseDiscoveredModel(raw, id);
      })
      .filter((model): model is DiscoveredModel => model !== undefined);
  }
  return [];
}
async function fetchJson(url: string, apiKey?: string): Promise<unknown> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (apiKey?.trim()) headers.Authorization = `Bearer ${apiKey.trim()}`;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(15_000) });
  if (res.status === 401 || res.status === 403) {
    throw new LlmDiscoveryError(`Provider rejected the API key (HTTP ${res.status}).`);
  }
  if (!res.ok) {
    throw new LlmDiscoveryError(`Provider models request failed: HTTP ${res.status}`);
  }
  return res.json();
}
export async function discoverModels(baseUrl: string, apiKey?: string): Promise<DiscoveredModel[]> {
  const base = validateBaseUrl(baseUrl);
  try {
    const data = await fetchJson(`${base}/models`, apiKey);
    const models = parseModelsResponse(data);
    if (models.length > 0) return enrichDiscoveredModels(base, models);
  } catch (err) {
    if (err instanceof LlmDiscoveryError && /rejected the API key/.test(err.message)) throw err;
    // fall through to Ollama shape
  }
  const tags = await fetchJson(`${base}/api/tags`, apiKey).catch(() => null);
  if (tags) {
    const models = parseModelsResponse(tags);
    if (models.length > 0) return enrichDiscoveredModels(base, models);
  }
  throw new LlmDiscoveryError(
    'No models endpoint responded at this base URL. Check the URL (OpenAI-compatible: .../v1) and API key.'
  );
}
export async function testProviderConnection(
  baseUrl: string,
  apiKey?: string
): Promise<{ ok: true; modelCount: number }> {
  const models = await discoverModels(baseUrl, apiKey);
  return { ok: true, modelCount: models.length };
}
