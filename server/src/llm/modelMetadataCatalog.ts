import fs from 'node:fs';
import path from 'node:path';
import { broadcastEvent } from '../core/events.js';
import type { DiscoveredModel } from './llmDiscovery.js';

export type ContextMetadataSource = 'provider-reported' | 'runtime-learned' | 'catalog';

export interface CatalogModelEntry {
  id: string;
  provider: string;
  contextWindowTokens?: number;
  maxOutputTokens?: number;
  inputModalities?: string[];
  outputModalities?: string[];
  reasoning?: {
    enabled?: boolean;
    supportedEfforts?: string[];
  };
  tools?: boolean;
}

export interface CatalogSnapshot {
  fetchedAt: number;
  providerCount: number;
  modelCount: number;
  byProviderModel: Map<string, CatalogModelEntry>;
  byModelId: Map<string, CatalogModelEntry>;
}

const MODELS_DEV_URL = 'https://models.dev/api.json';
const CATALOG_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

let cachedCatalog: CatalogSnapshot | null = null;
let inflightFetch: Promise<CatalogSnapshot | null> | null = null;
let autoSyncTimer: NodeJS.Timeout | null = null;

/** Exact runtime limits learned from real provider HTTP overflow errors (`baseUrl|model` -> tokens). */
const learnedRuntimeLimits = new Map<string, { tokens: number; learnedAt: number }>();
let learnedLimitsLoaded = false;

function learnedLimitsFilePath(): string {
  const dataDir = process.env.GATELOOM_DATA_DIR?.trim() || path.resolve(process.cwd(), 'data');
  return path.join(dataDir, 'learned-runtime-limits.json');
}

function loadLearnedRuntimeLimits(): void {
  if (learnedLimitsLoaded) return;
  learnedLimitsLoaded = true;
  try {
    const file = learnedLimitsFilePath();
    if (!fs.existsSync(file)) return;
    const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, { tokens?: unknown; learnedAt?: unknown }>;
    if (!raw || typeof raw !== 'object') return;
    for (const [k, v] of Object.entries(raw)) {
      const tokens = typeof v?.tokens === 'number' ? v.tokens : NaN;
      if (Number.isInteger(tokens) && tokens >= 1_024 && tokens <= 10_000_000) {
        learnedRuntimeLimits.set(k, {
          tokens,
          learnedAt: typeof v?.learnedAt === 'number' ? v.learnedAt : Date.now(),
        });
      }
    }
  } catch {
    // ignore corrupt/unreadable cache file safely
  }
}

function persistLearnedRuntimeLimits(): void {
  try {
    const file = learnedLimitsFilePath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const obj: Record<string, { tokens: number; learnedAt: number }> = {};
    for (const [k, v] of learnedRuntimeLimits.entries()) obj[k] = v;
    fs.writeFileSync(file, JSON.stringify(obj, null, 2), 'utf8');
  } catch {
    // best-effort persistence; never crash request path
  }
}

function normBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/$/, '').toLowerCase();
}

function normModel(modelId: string): string {
  return modelId.trim().toLowerCase();
}

function runtimeKey(baseUrl: string, modelId: string): string {
  return `${normBaseUrl(baseUrl)}|${normModel(modelId)}`;
}

export function inferCatalogProvider(baseUrl: string): string | undefined {
  const host = (() => {
    try {
      return new URL(baseUrl).hostname.toLowerCase();
    } catch {
      return baseUrl.toLowerCase();
    }
  })();
  if (host.includes('nvidia')) return 'nvidia';
  if (host.includes('openai')) return 'openai';
  if (host.includes('anthropic')) return 'anthropic';
  if (host.includes('googleapis') || host.includes('google')) return 'google';
  if (host.includes('deepseek')) return 'deepseek';
  if (host.includes('x.ai')) return 'xai';
  if (host.includes('moonshot')) return 'moonshotai';
  if (host.includes('openrouter')) return 'openrouter';
  if (host.includes('groq')) return 'groq';
  if (host.includes('mistral')) return 'mistral';
  if (host.includes('cohere')) return 'cohere';
  if (host.includes('fireworks')) return 'fireworks-ai';
  if (host.includes('together')) return 'togetherai';
  return undefined;
}

/**
 * Extracts the exact provider-enforced runtime context limit from an HTTP 400/413/422 error string.
 * Examples matched:
 * - "This model's maximum context length is 131072 tokens."
 * - "maximum context length: 65536"
 * - "context window limit of 262144 exceeded"
 */
export function parseRuntimeContextLimitFromError(detail: string): number | undefined {
  const text = detail.replace(/,/g, '');
  const patterns = [
    /maximum context length(?:\s+is|\s*[:=])\s*(\d{4,8})\s*(?:tokens?)?/i,
    /context(?:[_\s-]+(?:window|length|limit))+(?:\s+is|\s+of|\s*[:=])\s*(\d{4,8})\s*(?:tokens?)?/i,
    /max(?:_|\s|-)+model(?:_|\s|-)+len(?:\s+is|\s*[:=])\s*(\d{4,8})/i,
    /prompt is too long[:\s]+\d+\s*tokens?\s*>\s*(\d{4,8})\s*(?:maximum|limit)?/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (!m) continue;
    const n = Number(m[1]);
    if (Number.isInteger(n) && n >= 1_024 && n <= 10_000_000) return n;
  }
  return undefined;
}

export function recordLearnedRuntimeLimit(baseUrl: string, modelId: string, tokens: number): void {
  if (!baseUrl.trim() || !modelId.trim() || !Number.isInteger(tokens) || tokens < 1_024 || tokens > 10_000_000) return;
  loadLearnedRuntimeLimits();
  learnedRuntimeLimits.set(runtimeKey(baseUrl, modelId), { tokens, learnedAt: Date.now() });
  persistLearnedRuntimeLimits();
  broadcastEvent('llm:metadata', {
    kind: 'runtime-learned',
    baseUrl: normBaseUrl(baseUrl),
    model: modelId,
    contextWindowTokens: tokens,
    contextWindowSource: 'runtime-learned',
    ts: Date.now(),
  });
}

export function getLearnedRuntimeLimit(baseUrl: string, modelId: string): number | undefined {
  loadLearnedRuntimeLimits();
  return learnedRuntimeLimits.get(runtimeKey(baseUrl, modelId))?.tokens;
}

export function clearLearnedRuntimeLimits(): void {
  learnedLimitsLoaded = true;
  learnedRuntimeLimits.clear();
  persistLearnedRuntimeLimits();
}

function asPositiveInt(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= 10_000_000 ? v : undefined;
}

function asStringArray(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out = v.filter((x): x is string => typeof x === 'string' && x.length > 0);
  return out.length > 0 ? out : undefined;
}

/** Pure parser for `https://models.dev/api.json` — unit-tested without network. */
export function parseModelsDevCatalog(data: unknown, nowMs = Date.now()): CatalogSnapshot {
  const byProviderModel = new Map<string, CatalogModelEntry>();
  const byModelId = new Map<string, CatalogModelEntry>();
  let providerCount = 0;

  if (data && typeof data === 'object' && !Array.isArray(data)) {
    for (const [providerId, rawProvider] of Object.entries(data as Record<string, unknown>)) {
      if (!rawProvider || typeof rawProvider !== 'object') continue;
      const modelsObj = (rawProvider as { models?: unknown }).models;
      if (!modelsObj || typeof modelsObj !== 'object' || Array.isArray(modelsObj)) continue;
      providerCount += 1;
      const pKey = providerId.toLowerCase();

      for (const [modelKey, rawModel] of Object.entries(modelsObj as Record<string, unknown>)) {
        if (!rawModel || typeof rawModel !== 'object') continue;
        const m = rawModel as Record<string, unknown>;
        const id = typeof m.id === 'string' && m.id.trim() ? m.id.trim() : modelKey;
        const limit = m.limit && typeof m.limit === 'object' ? (m.limit as Record<string, unknown>) : undefined;
        const modalities =
          m.modalities && typeof m.modalities === 'object' ? (m.modalities as Record<string, unknown>) : undefined;
        const reasoningOpts = Array.isArray(m.reasoning_options) ? m.reasoning_options : [];
        let supportedEfforts: string[] | undefined;
        for (const opt of reasoningOpts) {
          if (opt && typeof opt === 'object' && (opt as { type?: unknown }).type === 'effort') {
            supportedEfforts = asStringArray((opt as { values?: unknown }).values);
            if (supportedEfforts) break;
          }
        }
        const entry: CatalogModelEntry = {
          id,
          provider: pKey,
          contextWindowTokens: asPositiveInt(limit?.context),
          maxOutputTokens: asPositiveInt(limit?.output),
          inputModalities: asStringArray(modalities?.input),
          outputModalities: asStringArray(modalities?.output),
          ...(typeof m.reasoning === 'boolean' || supportedEfforts
            ? {
                reasoning: {
                  ...(typeof m.reasoning === 'boolean' ? { enabled: m.reasoning } : {}),
                  ...(supportedEfforts ? { supportedEfforts } : {}),
                },
              }
            : {}),
          ...(typeof m.tool_call === 'boolean' ? { tools: m.tool_call } : {}),
        };
        const mNorm = normModel(id);
        byProviderModel.set(`${pKey}|${mNorm}`, entry);
        byProviderModel.set(`${pKey}|${normModel(modelKey)}`, entry);
        if (!byModelId.has(mNorm)) byModelId.set(mNorm, entry);
        const bare = mNorm.includes('/') ? mNorm.split('/').pop()! : mNorm;
        if (bare && !byModelId.has(bare)) byModelId.set(bare, entry);
      }
    }
  }

  return {
    fetchedAt: nowMs,
    providerCount,
    modelCount: byProviderModel.size,
    byProviderModel,
    byModelId,
  };
}

export async function getModelsDevCatalog(forceRefresh = false): Promise<CatalogSnapshot | null> {
  if (!forceRefresh && cachedCatalog && Date.now() - cachedCatalog.fetchedAt < CATALOG_TTL_MS) {
    return cachedCatalog;
  }
  if (inflightFetch && !forceRefresh) return inflightFetch;

  inflightFetch = (async () => {
    try {
      const res = await fetch(MODELS_DEV_URL, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) return cachedCatalog;
      const json = (await res.json()) as unknown;
      const parsed = parseModelsDevCatalog(json);
      if (parsed.providerCount > 0) {
        cachedCatalog = parsed;
        broadcastEvent('llm:metadata', {
          kind: 'catalog-synced',
          providerCount: parsed.providerCount,
          modelCount: parsed.modelCount,
          fetchedAt: parsed.fetchedAt,
        });
      }
      return cachedCatalog;
    } catch {
      return cachedCatalog;
    } finally {
      inflightFetch = null;
    }
  })();

  return inflightFetch;
}

function candidateModelKeys(modelId: string): string[] {
  const mNorm = normModel(modelId);
  const bare = mNorm.includes('/') ? mNorm.split('/').pop()! : mNorm;
  const out: string[] = [];
  const push = (k: string) => {
    if (k && !out.includes(k)) out.push(k);
  };
  push(mNorm);
  push(bare);
  // Strip dated snapshot suffixes (e.g. -20250514, -2025-05-14, @20250514, -latest) so older snapshots still match models.dev.
  for (const base of [mNorm, bare]) {
    const stripped = base.replace(/(?:@|[-_])(?:\d{8}|\d{4}-\d{2}-\d{2}|latest)$/i, '');
    if (stripped !== base) {
      push(stripped);
      push(`${stripped}-0`);
    }
    const noZero = stripped.replace(/-0$/, '');
    if (noZero !== stripped) push(noZero);
  }
  return out;
}

export function lookupCatalogEntry(
  catalog: CatalogSnapshot | null | undefined,
  baseUrl: string,
  modelId: string,
): CatalogModelEntry | undefined {
  if (!catalog) return undefined;
  const provider = inferCatalogProvider(baseUrl);
  const keys = candidateModelKeys(modelId);
  if (provider) {
    for (const key of keys) {
      const exact = catalog.byProviderModel.get(`${provider}|${key}`);
      if (exact) return exact;
    }
  }
  for (const key of keys) {
    const found = catalog.byModelId.get(key);
    if (found) return found;
  }
  return undefined;
}

/**
 * Enriches a discovered model WITHOUT overwriting any metadata reported directly by the provider.
 * Precedence: provider-reported > runtime-learned > models.dev catalog > undefined.
 */
export function enrichDiscoveredModel(
  baseUrl: string,
  model: DiscoveredModel,
  catalog?: CatalogSnapshot | null,
): DiscoveredModel {
  const learnedTokens = getLearnedRuntimeLimit(baseUrl, model.id);
  const cat = lookupCatalogEntry(catalog, baseUrl, model.id);

  let contextWindowTokens = model.contextWindowTokens;
  let contextWindowSource: ContextMetadataSource | undefined =
    model.contextWindowTokens !== undefined ? 'provider-reported' : undefined;
  if (learnedTokens !== undefined) {
    contextWindowTokens = learnedTokens;
    contextWindowSource = 'runtime-learned';
  } else if (contextWindowTokens === undefined && cat?.contextWindowTokens !== undefined) {
    contextWindowTokens = cat.contextWindowTokens;
    contextWindowSource = 'catalog';
  }

  const reasoning = model.reasoning ?? cat?.reasoning;
  const reasoningSource: 'provider-reported' | 'catalog' | undefined =
    model.reasoning !== undefined ? 'provider-reported' : cat?.reasoning !== undefined ? 'catalog' : undefined;

  return {
    ...model,
    ...(contextWindowTokens !== undefined ? { contextWindowTokens, contextWindowSource } : {}),
    ...(model.maxOutputTokens === undefined && cat?.maxOutputTokens !== undefined
      ? { maxOutputTokens: cat.maxOutputTokens }
      : {}),
    ...(model.inputModalities === undefined && cat?.inputModalities !== undefined
      ? { inputModalities: cat.inputModalities }
      : {}),
    ...(model.outputModalities === undefined && cat?.outputModalities !== undefined
      ? { outputModalities: cat.outputModalities }
      : {}),
    ...(reasoning !== undefined ? { reasoning, reasoningSource } : {}),
    ...(model.tools === undefined && cat?.tools !== undefined ? { tools: cat.tools } : {}),
  };
}

export async function enrichDiscoveredModels(baseUrl: string, models: DiscoveredModel[]): Promise<DiscoveredModel[]> {
  const catalog = await getModelsDevCatalog(false);
  return models.map((m) => enrichDiscoveredModel(baseUrl, m, catalog));
}

export function getCatalogStatus() {
  loadLearnedRuntimeLimits();
  return {
    loaded: Boolean(cachedCatalog),
    providerCount: cachedCatalog?.providerCount ?? 0,
    modelCount: cachedCatalog?.modelCount ?? 0,
    fetchedAt: cachedCatalog?.fetchedAt ?? null,
    learnedRuntimeLimitCount: learnedRuntimeLimits.size,
  };
}

/**
 * Automatically warms `models.dev` metadata on server boot and keeps it fresh in the background
 * every 6 hours — zero manual Refresh button needed.
 */
export function startAutoCatalogSync(): void {
  loadLearnedRuntimeLimits();
  void getModelsDevCatalog(false);
  if (autoSyncTimer) return;
  autoSyncTimer = setInterval(() => {
    void getModelsDevCatalog(true);
  }, CATALOG_TTL_MS);
  autoSyncTimer.unref?.();
}
