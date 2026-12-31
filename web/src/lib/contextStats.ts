import type { AgentUsage, ComposerContextSnapshot } from '../api/apiTypes.ts';
import { detectCapability } from './modelCatalog.ts';

export type ContextCategoryId = 'system' | 'messages' | 'tools' | 'tool_outputs';

export interface ContextCategory {
  id: ContextCategoryId;
  label: string;
  color: string;
  tokens: number;
  pct: number;
  detail: string;
}

export interface ContextBarPoint {
  step: number;
  category: ContextCategoryId;
  tokens: number;
  pct: number;
  label: string;
  measured: boolean;
  model: string;
}

export interface ContextToolMeta {
  toolCount: number;
  toolSchemaChars: number;
  systemPromptChars: number;
  categoryCount: number;
  rulesChars: number;
}

export interface ContextStatsOptions {
  sessionId?: string;
  model?: string | null;
  modelContextWindowTokens?: number | null;
  toolMeta?: ContextToolMeta | null;
  snapshots?: ComposerContextSnapshot[];
}

export interface ContextStats {
  budget: number;
  used: number;
  estimatedUsed: number;
  pct: number;
  isMeasured: boolean;
  model: string;
  snapshot: ComposerContextSnapshot | null;
  usage: AgentUsage | null;
  categories: ContextCategory[];
  timeline: ContextBarPoint[];
  rawPayload: unknown;
}

export interface TreemapBox {
  id: ContextCategoryId;
  label: string;
  color: string;
  tokens: number;
  pct: number;
  /** Percentages [0..100] inside the treemap container. */
  x: number;
  y: number;
  w: number;
  h: number;
}

const DEFAULT_CONTEXT_BUDGET = 128_000;

export function inferModelContextBudget(model?: string | null): number {
  return detectCapability((model ?? '').trim()).context ?? DEFAULT_CONTEXT_BUDGET;
}

function estimateCharTokens(chars: number): number {
  return chars > 0 ? Math.max(1, Math.ceil(chars / 4)) : 0;
}

export function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}k`;
  return String(n);
}

export function formatPct(pct: number): string {
  if (pct <= 0) return '0%';
  if (pct < 0.1) return '<0.1%';
  if (pct < 1) return `${pct.toFixed(1)}%`;
  return `${Math.round(pct)}%`;
}

/** Squarified treemap with exact percentage boxes for the estimated prompt breakdown. */
export function layoutSquarifiedTreemap(
  items: Array<{ id: ContextCategoryId; label: string; color: string; tokens: number; pct: number }>,
  w0 = 480,
  h0 = 112,
): TreemapBox[] {
  const list = items.filter((it) => it.tokens > 0).sort((a, b) => b.tokens - a.tokens);
  const total = list.reduce((acc, it) => acc + it.tokens, 0);
  if (list.length === 0 || total <= 0) return [];

  const worstAspect = (row: typeof list, rowSum: number, side: number, remSum: number, remArea: number) => {
    if (rowSum <= 0 || side <= 0 || remSum <= 0 || remArea <= 0) return Infinity;
    const thickness = ((rowSum / remSum) * remArea) / side;
    if (thickness <= 0) return Infinity;
    let worst = 0;
    for (const it of row) {
      const len = ((it.tokens / remSum) * remArea) / thickness;
      const ratio = len > thickness ? len / thickness : thickness / Math.max(0.0001, len);
      if (ratio > worst) worst = ratio;
    }
    return worst;
  };

  const out: TreemapBox[] = [];
  let x = 0;
  let y = 0;
  let w = w0;
  let h = h0;
  let remSum = total;
  let idx = 0;
  while (idx < list.length) {
    const horizontal = w >= h;
    const side = horizontal ? h : w;
    const remArea = w * h;
    const row: typeof list = [list[idx]];
    let rowSum = list[idx++].tokens;
    while (idx < list.length) {
      const before = worstAspect(row, rowSum, side, remSum, remArea);
      const next = list[idx];
      row.push(next);
      if (worstAspect(row, rowSum + next.tokens, side, remSum, remArea) <= before) {
        rowSum += next.tokens;
        idx++;
      } else {
        row.pop();
        break;
      }
    }
    const stripFraction = rowSum / remSum;
    if (horizontal) {
      const stripW = w * stripFraction;
      let cy = y;
      for (const item of row) {
        const ch = h * (item.tokens / rowSum);
        out.push({ ...item, x: (x / w0) * 100, y: (cy / h0) * 100, w: (stripW / w0) * 100, h: (ch / h0) * 100 });
        cy += ch;
      }
      x += stripW;
      w -= stripW;
    } else {
      const stripH = h * stripFraction;
      let cx = x;
      for (const item of row) {
        const cw = w * (item.tokens / rowSum);
        out.push({ ...item, x: (cx / w0) * 100, y: (y / h0) * 100, w: (cw / w0) * 100, h: (stripH / h0) * 100 });
        cx += cw;
      }
      y += stripH;
      h -= stripH;
    }
    remSum -= rowSum;
  }
  return out;
}

/**
 * Uses provider-reported prompt tokens for the current model request when available.
 * The categorized breakdown stays an estimate because providers do not expose per-role token counts.
 */
export function computeContextStats(
  messageCount: number,
  messageChars: number,
  options?: ContextStatsOptions,
): ContextStats {
  const meta = options?.toolMeta;
  const snapshots = (options?.snapshots ?? []).filter(
    (item) => !options?.sessionId || !item.sessionId || item.sessionId === options.sessionId,
  );
  const requestedModel = (options?.model ?? '').trim();
  const snapshot = [...snapshots].reverse().find((item) => !requestedModel || item.model === requestedModel) ?? null;
  const model = requestedModel || snapshot?.model || '';
  const budget = snapshot?.contextWindowTokens ?? options?.modelContextWindowTokens ?? inferModelContextBudget(model);
  const systemTokens = snapshot?.systemTokens ?? (meta ? estimateCharTokens(meta.systemPromptChars) : 0);
  const messageTokens = snapshot?.conversationTokens ?? estimateCharTokens(messageChars);
  const toolTokens = snapshot?.toolSchemaTokens ?? (meta ? estimateCharTokens(meta.toolSchemaChars) : 0);
  const toolOutputTokens = snapshot?.toolOutputTokens ?? 0;
  const estimatedUsed = snapshot?.estimatedPromptTokens ?? systemTokens + messageTokens + toolTokens + toolOutputTokens;
  const isMeasured = snapshot?.status === 'measured' && snapshot.providerPromptTokens !== undefined;
  const used = isMeasured ? snapshot.providerPromptTokens! : snapshot?.estimatedPromptTokens ?? estimatedUsed;
  const denom = Math.max(1, estimatedUsed);
  const categoryRows: Array<Omit<ContextCategory, 'pct'>> = [
    { id: 'system', label: 'System & workspace', color: '#64748b', tokens: systemTokens, detail: 'System prompt' },
    { id: 'messages', label: 'Chat messages', color: '#cbd5e1', tokens: messageTokens, detail: `${messageCount} msg${messageCount === 1 ? '' : 's'}` },
    { id: 'tools', label: 'Tool schemas', color: '#818cf8', tokens: toolTokens, detail: meta ? `${meta.toolCount} tools` : 'Tool catalog' },
    { id: 'tool_outputs', label: 'Tool results', color: '#60a5fa', tokens: toolOutputTokens, detail: snapshot ? 'Current request' : 'No tool results yet' },
  ];
  const categories: ContextCategory[] = categoryRows
    .map((item) => ({ ...item, pct: item.tokens > 0 ? (item.tokens / denom) * 100 : 0 }))
    .sort((a, b) => b.tokens - a.tokens);
  const timeline: ContextBarPoint[] = snapshots.slice(-42).map((item, index) => {
    const dominant = categories.reduce((best, category) => {
      const amount = category.id === 'system' ? item.systemTokens
        : category.id === 'messages' ? item.conversationTokens
          : category.id === 'tools' ? item.toolSchemaTokens
            : item.toolOutputTokens;
      return amount > best.tokens ? { category, tokens: amount } : best;
    }, { category: categories[0], tokens: -1 }).category;
    const requestTokens = item.providerPromptTokens ?? item.estimatedPromptTokens;
    return {
      step: index + 1,
      category: dominant?.id ?? 'messages',
      tokens: requestTokens,
      pct: (requestTokens / Math.max(1, item.contextWindowTokens)) * 100,
      label: `${item.model} · ${item.requestId}`,
      measured: item.providerPromptTokens !== undefined,
      model: item.model,
    };
  });
  if (timeline.length === 0 && estimatedUsed > 0) {
    timeline.push({
      step: 1,
      category: categories[0]?.id ?? 'messages',
      tokens: estimatedUsed,
      pct: (estimatedUsed / Math.max(1, budget)) * 100,
      label: `${model || 'Selected model'} · draft estimate`,
      measured: false,
      model,
    });
  }

  return {
    budget,
    used,
    estimatedUsed,
    pct: (used / Math.max(1, budget)) * 100,
    isMeasured,
    model,
    snapshot,
    usage: snapshot?.usage ?? null,
    categories,
    timeline,
    rawPayload: {
      note: isMeasured
        ? 'Provider-reported prompt token count for the latest request; component breakdown is estimated.'
        : 'Estimated from the active Composer transcript, system prompt, and tool schemas. Scan history is excluded.',
      sessionId: snapshot?.sessionId ?? null,
      model: model || null,
      contextWindowTokens: budget,
      promptTokens: used,
      estimatedPromptTokens: snapshot?.estimatedPromptTokens ?? estimatedUsed,
      providerPromptTokens: snapshot?.providerPromptTokens ?? null,
      categories,
      requests: snapshots,
    },
  };
}
