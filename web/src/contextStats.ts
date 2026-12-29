import type { ScanRun } from './api.ts';
import type { AgentUsage } from './apiTypes.ts';

export type ContextCategoryId =
  | 'configs'
  | 'findings'
  | 'diffs'
  | 'audit'
  | 'messages'
  | 'tools'
  | 'rules'
  | 'system';

export interface ContextCategory {
  id: ContextCategoryId;
  label: string;
  color: string;
  tokens: number;
  pct: number;
  detail: string;
  section: 'session' | 'setup';
}

export interface ContextBarPoint {
  step: number;
  category: ContextCategoryId;
  tokens: number;
  cumulative: number;
  label: string;
}

export interface ContextToolMeta {
  toolCount: number;
  toolSchemaChars: number;
  systemPromptChars: number;
  categoryCount: number;
  rulesChars: number;
}

export interface ContextStatsOptions {
  model?: string | null;
  toolMeta?: ContextToolMeta | null;
  liveUsage?: AgentUsage | null;
}

export interface ContextStats {
  budget: number;
  used: number;
  pct: number;
  sessionTokens: number;
  setupTokens: number;
  peakStepTokens: number;
  firstCumulative: number;
  lastCumulative: number;
  isLiveUsage: boolean;
  liveUsage: AgentUsage | null;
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
  const m = (model ?? '').trim().toLowerCase();
  if (!m) return DEFAULT_CONTEXT_BUDGET;
  if (m.includes('gemini-2.5') || m.includes('gemini-2.0') || m.includes('gemini-1.5') || m.includes('gpt-4.1')) {
    return 1_000_000;
  }
  if (m.includes('claude') || m.includes('o1-') || m.includes('o3-') || m.includes('o4-') || m === 'o1' || m === 'o3') {
    return 200_000;
  }
  if (m.includes('deepseek')) return 64_000;
  if (m.includes('llama') || m.includes('qwen') || m.includes('mistral') || m.includes('gemma') || m.includes('phi')) {
    return 32_000;
  }
  return DEFAULT_CONTEXT_BUDGET;
}

function estTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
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

/**
 * Bruls-Huizing-van Wijk squarified treemap returning exact `[0..100]` percentage boxes
 * so tiles pack naturally into a 2D tray like OpenCode's Context Map.
 */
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
      const r = len > thickness ? len / thickness : thickness / Math.max(0.0001, len);
      if (r > worst) worst = r;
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
    const horiz = w >= h;
    const side = horiz ? h : w;
    const remArea = w * h;
    const row: typeof list = [list[idx]];
    let rowSum = list[idx++].tokens;
    while (idx < list.length) {
      const cand = list[idx];
      const curWorst = worstAspect(row, rowSum, side, remSum, remArea);
      row.push(cand);
      if (worstAspect(row, rowSum + cand.tokens, side, remSum, remArea) <= curWorst) {
        rowSum += cand.tokens;
        idx++;
      } else {
        row.pop();
        break;
      }
    }
    const stripFrac = rowSum / remSum;
    if (horiz) {
      const stripW = w * stripFrac;
      let cy = y;
      for (const it of row) {
        const ch = h * (it.tokens / rowSum);
        out.push({
          ...it,
          x: (x / w0) * 100,
          y: (cy / h0) * 100,
          w: (stripW / w0) * 100,
          h: (ch / h0) * 100,
        });
        cy += ch;
      }
      x += stripW;
      w -= stripW;
    } else {
      const stripH = h * stripFrac;
      let cx = x;
      for (const it of row) {
        const cw = w * (it.tokens / rowSum);
        out.push({
          ...it,
          x: (cx / w0) * 100,
          y: (y / h0) * 100,
          w: (cw / w0) * 100,
          h: (stripH / h0) * 100,
        });
        cx += cw;
      }
      y += stripH;
      h -= stripH;
    }
    remSum -= rowSum;
  }
  return out;
}

function bucketSteps(
  steps: Array<{ category: ContextCategoryId; tokens: number; label: string }>,
  maxBars = 42,
): Array<{ category: ContextCategoryId; tokens: number; label: string }> {
  if (steps.length <= maxBars) return steps;
  const setup = steps[0];
  const rest = steps.slice(1);
  const buckets = maxBars - 1;
  const per = Math.ceil(rest.length / buckets);
  const out: Array<{ category: ContextCategoryId; tokens: number; label: string }> = [setup];
  for (let i = 0; i < rest.length; i += per) {
    const chunk = rest.slice(i, i + per);
    const tokens = chunk.reduce((s, c) => s + c.tokens, 0);
    // Pick the dominant category in the bucket so bar color matches token mass.
    const dominant = [...chunk].sort((a, b) => b.tokens - a.tokens)[0];
    const label = chunk.length === 1 ? chunk[0].label : `${chunk.length} events (${dominant.category})`;
    out.push({ category: dominant.category, tokens, label });
  }
  return out;
}

/**
 * Computes exact, consistent context token usage from the active GateLoom scan,
 * live tool/prompt metadata from `/api/composer/tools`, active model context window,
 * and optional live LLM provider usage stats.
 *
 * Invariant: `timeline.at(-1)?.cumulative === used` always holds with zero drift.
 */
export function computeContextStats(
  run: ScanRun | null,
  messageCount: number,
  messageChars: number,
  options?: ContextStatsOptions,
): ContextStats {
  const budget = inferModelContextBudget(options?.model);
  const meta = options?.toolMeta;
  const liveUsage = options?.liveUsage && options.liveUsage.totalTokens > 0 ? options.liveUsage : null;

  const fallbackPrompt =
    'You are GateLoom, an autonomous engineering & security agent for universal 8-category cross-file risk verification.';
  const fallbackRules =
    '8 universal categories: CI/CD, Containers, Kubernetes/Helm, IaC/Terraform, Serverless/Edge, Packages, Secrets/Headers, Governance.';

  // Measure every item individually so category totals and timeline steps match exactly.
  const fileSteps = (run?.files ?? []).map((f) => ({
    category: 'configs' as const,
    tokens: estTokens(f.content),
    label: f.path,
  }));
  const configTokens = fileSteps.reduce((s, f) => s + f.tokens, 0);

  const hasFindings = Boolean(run && (run.findings.length > 0 || run.chains.length > 0));
  const findingSteps = hasFindings && run
    ? [
        ...run.findings.map((f) => ({
          category: 'findings' as const,
          tokens: estTokens(JSON.stringify(f)),
          label: `${f.ruleId}: ${f.filePath}`,
        })),
        ...run.chains.map((c) => ({
          category: 'findings' as const,
          tokens: estTokens(JSON.stringify(c)),
          label: `chain ${c.id}`,
        })),
      ]
    : [];
  const findingsTokens = findingSteps.reduce((s, x) => s + x.tokens, 0);

  const diffTokens = run && run.combinedDiff.length > 0 ? estTokens(run.combinedDiff) : 0;

  const auditSteps = (run?.auditTrail ?? []).map((ev) => ({
    category: 'audit' as const,
    tokens: estTokens(JSON.stringify(ev)),
    label: `${ev.stage}: ${ev.message.slice(0, 44)}`,
  }));
  const auditTokens = auditSteps.reduce((s, x) => s + x.tokens, 0);

  const messageTokens = messageChars > 0 ? Math.max(1, Math.ceil(messageChars / 4)) : 0;
  const toolsTokens = meta ? Math.max(1, Math.ceil(meta.toolSchemaChars / 4)) : 0;
  const rulesTokens = meta ? Math.max(1, Math.ceil(meta.rulesChars / 4)) : estTokens(fallbackRules);
  const systemTokens = meta ? Math.max(1, Math.ceil(meta.systemPromptChars / 4)) : estTokens(fallbackPrompt);

  const counts: Record<ContextCategoryId, { label: string; color: string; tokens: number; detail: string; section: 'session' | 'setup' }> = {
    configs: {
      label: 'Config files',
      color: '#4ade80',
      tokens: configTokens,
      detail: run ? `${run.files.length} file${run.files.length === 1 ? '' : 's'}` : '0 files',
      section: 'session',
    },
    findings: {
      label: 'Findings & chains',
      color: '#fbbf24',
      tokens: findingsTokens,
      detail: run ? `${run.findings.length}f · ${run.chains.length}c` : '0f · 0c',
      section: 'session',
    },
    diffs: {
      label: 'Patch diffs',
      color: '#a78bfa',
      tokens: diffTokens,
      detail: run ? `${run.patchAttempts.length} attempt${run.patchAttempts.length === 1 ? '' : 's'}` : '0 attempts',
      section: 'session',
    },
    audit: {
      label: 'Audit trail',
      color: '#60a5fa',
      tokens: auditTokens,
      detail: run ? `${run.auditTrail.length} event${run.auditTrail.length === 1 ? '' : 's'}` : '0 events',
      section: 'session',
    },
    messages: {
      label: 'Messages',
      color: '#cbd5e1',
      tokens: messageTokens,
      detail: `${messageCount} msg${messageCount === 1 ? '' : 's'}`,
      section: 'session',
    },
    tools: {
      label: 'Tool catalog',
      color: '#818cf8',
      tokens: toolsTokens,
      detail: meta ? `${meta.toolCount} tools` : 'loading…',
      section: 'setup',
    },
    rules: {
      label: 'Category rules',
      color: '#2dd4bf',
      tokens: rulesTokens,
      detail: `${meta?.categoryCount ?? 8} categories`,
      section: 'setup',
    },
    system: {
      label: 'System prompt',
      color: '#64748b',
      tokens: systemTokens,
      detail: 'Core policy',
      section: 'setup',
    },
  };

  const used = Object.values(counts).reduce((sum, c) => sum + c.tokens, 0);
  const denom = Math.max(1, used);
  const categories: ContextCategory[] = (Object.entries(counts) as Array<[ContextCategoryId, typeof counts.configs]>)
    .map(([id, c]) => ({
      id,
      label: c.label,
      color: c.color,
      tokens: c.tokens,
      pct: c.tokens > 0 ? (c.tokens / denom) * 100 : 0,
      detail: c.detail,
      section: c.section,
    }))
    .sort((a, b) => b.tokens - a.tokens);

  const sessionTokens = categories.filter((c) => c.section === 'session').reduce((s, c) => s + c.tokens, 0);
  const setupTokens = categories.filter((c) => c.section === 'setup').reduce((s, c) => s + c.tokens, 0);

  // Build exact chronological steps summing strictly to `used`.
  const msgSteps: Array<{ category: ContextCategoryId; tokens: number; label: string }> = [];
  if (messageTokens > 0) {
    const slots = Math.max(1, Math.min(messageCount, 12));
    const base = Math.floor(messageTokens / slots);
    let rem = messageTokens - base * slots;
    for (let i = 0; i < slots; i++) {
      const t = base + (rem > 0 ? 1 : 0);
      if (rem > 0) rem -= 1;
      if (t > 0) msgSteps.push({ category: 'messages', tokens: t, label: `Message #${i + 1}` });
    }
  }

  const allSteps: Array<{ category: ContextCategoryId; tokens: number; label: string }> = [
    { category: 'system', tokens: setupTokens, label: 'Setup & rules (tools, categories, system)' },
    ...fileSteps,
    ...findingSteps,
    ...(diffTokens > 0 ? [{ category: 'diffs' as const, tokens: diffTokens, label: 'Combined patch diff' }] : []),
    ...auditSteps,
    ...msgSteps,
  ];

  const compactSteps = bucketSteps(allSteps, 42);
  let running = 0;
  let peakStepTokens = 0;
  const timeline: ContextBarPoint[] = compactSteps.map((st, idx) => {
    running += st.tokens;
    if (idx > 0 && st.tokens > peakStepTokens) peakStepTokens = st.tokens;
    return {
      step: idx + 1,
      category: st.category,
      tokens: st.tokens,
      cumulative: running,
      label: st.label,
    };
  });
  if (peakStepTokens === 0 && timeline.length > 0) peakStepTokens = timeline[0].tokens;

  return {
    budget,
    used,
    pct: Math.min(100, (used / budget) * 100),
    sessionTokens,
    setupTokens,
    peakStepTokens,
    firstCumulative: timeline[0]?.cumulative ?? 0,
    lastCumulative: timeline[timeline.length - 1]?.cumulative ?? 0,
    isLiveUsage: Boolean(liveUsage),
    liveUsage,
    categories,
    timeline,
    rawPayload: {
      note: meta
        ? 'Exact serialized sizes (~4 chars/token) with live /api/composer/tools schema metadata.'
        : 'Estimated token counts (~4 chars/token) from active GateLoom session data.',
      budget,
      model: options?.model ?? null,
      usedEstTokens: used,
      sessionTokens,
      setupTokens,
      timelineLastCumulative: timeline[timeline.length - 1]?.cumulative ?? 0,
      liveUsage,
      scanId: run?.id ?? null,
      categories,
      steps: timeline.length,
    },
  };
}
