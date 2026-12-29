import { isPrivateOrBlockedHost } from './browserScanner.js';

/**
 * LLM provider discovery + connection test.
 * Talks to OpenAI-compatible `/models` endpoints (and Ollama's `/api/tags` shape).
 * Keys are used for the single outbound request only and never stored.
 */
export interface DiscoveredModel {
  id: string;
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
/** Pure parser for both response shapes — unit-tested without network. */
export function parseModelsResponse(data: unknown): DiscoveredModel[] {
  if (data && typeof data === 'object' && Array.isArray((data as { data?: unknown }).data)) {
    const list = (data as { data: Array<{ id?: unknown }> }).data;
    return list
      .filter((m) => typeof m?.id === 'string')
      .map((m) => ({ id: m.id as string }));
  }
  if (data && typeof data === 'object' && Array.isArray((data as { models?: unknown }).models)) {
    const list = (data as { models: Array<{ name?: unknown; id?: unknown }> }).models;
    return list
      .map((m) => (typeof m?.name === 'string' ? m.name : typeof m?.id === 'string' ? m.id : null))
      .filter((id): id is string => id !== null)
      .map((id) => ({ id }));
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
    if (models.length > 0) return models;
  } catch (err) {
    if (err instanceof LlmDiscoveryError && /rejected the API key/.test(err.message)) throw err;
    // fall through to Ollama shape
  }
  const tags = await fetchJson(`${base}/api/tags`, apiKey).catch(() => null);
  if (tags) {
    const models = parseModelsResponse(tags);
    if (models.length > 0) return models;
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
