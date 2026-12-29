import type { ScanRun } from './api.ts';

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

export interface ContextStats {
  budget: number;
  used: number;
  pct: number;
  sessionTokens: number;
  setupTokens: number;
  peakStepTokens: number;
  firstCumulative: number;
  lastCumulative: number;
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

const CONTEXT_BUDGET = 128_000;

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

/**
 * Computes real estimated token usage from the active GateLoom scan and composer messages
 * using ~4 chars/token approximation (clearly labeled as estimated).
 */
export function computeContextStats(
  run: ScanRun | null,
  messageCount: number,
  messageChars: number,
): ContextStats {
  const configsText = run ? run.files.map((f) => f.content).join('\n') : '';
  const findingsText = run ? JSON.stringify({ findings: run.findings, chains: run.chains }) : '';
  const diffsText = run ? run.combinedDiff : '';
  const auditText = run ? JSON.stringify(run.auditTrail) : '';
  const systemText = 'GateLoom deterministic universal scanner + cross-file correlator (CF-001..CF-008) + advisory contract.';
  const toolsText = '25 registered tools: core scan/GitHub Ops (10), GitHub App (3), Secure Browser (7), local workspace/git (5).';
  const rulesText = '8 universal categories: CI/CD, Containers, Kubernetes, IaC/Terraform, Serverless/Edge, Packages, Secrets/Headers, Governance.';

  const counts: Record<ContextCategoryId, { label: string; color: string; tokens: number; detail: string; section: 'session' | 'setup' }> = {
    configs: {
      label: 'Config files',
      color: '#4ade80',
      tokens: estTokens(configsText),
      detail: run ? `${run.files.length} file${run.files.length === 1 ? '' : 's'}` : '0 files',
      section: 'session',
    },
    findings: {
      label: 'Findings & chains',
      color: '#fbbf24',
      tokens: estTokens(findingsText),
      detail: run ? `${run.findings.length}f · ${run.chains.length}c` : 'none',
      section: 'session',
    },
    diffs: {
      label: 'Patch diffs',
      color: '#a78bfa',
      tokens: estTokens(diffsText),
      detail: run ? `${run.patchAttempts.length} attempt${run.patchAttempts.length === 1 ? '' : 's'}` : 'none',
      section: 'session',
    },
    audit: {
      label: 'Audit trail',
      color: '#60a5fa',
      tokens: estTokens(auditText),
      detail: run ? `${run.auditTrail.length} event${run.auditTrail.length === 1 ? '' : 's'}` : '0 events',
      section: 'session',
    },
    messages: {
      label: 'Messages',
      color: '#cbd5e1',
      tokens: messageChars > 0 ? Math.max(1, Math.ceil(messageChars / 4)) : 0,
      detail: `${messageCount} msg${messageCount === 1 ? '' : 's'}`,
      section: 'session',
    },
    tools: {
      label: 'Tool catalog',
      color: '#818cf8',
      tokens: estTokens(toolsText) + 120,
      detail: '25 tools',
      section: 'setup',
    },
    rules: {
      label: 'Category rules',
      color: '#2dd4bf',
      tokens: estTokens(rulesText) + 80,
      detail: '8 categories',
      section: 'setup',
    },
    system: {
      label: 'System prompt',
      color: '#64748b',
      tokens: estTokens(systemText) + 90,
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
      pct: (c.tokens / denom) * 100,
      detail: c.detail,
      section: c.section,
    }))
    .sort((a, b) => b.tokens - a.tokens);

  const sessionTokens = categories.filter((c) => c.section === 'session').reduce((s, c) => s + c.tokens, 0);
  const setupTokens = categories.filter((c) => c.section === 'setup').reduce((s, c) => s + c.tokens, 0);

  // Build real chronological step bars from setup, scan files, audit events, and messages
  const rawSteps: Array<{ category: ContextCategoryId; tokens: number; label: string }> = [
    { category: 'system', tokens: setupTokens, label: 'Setup & rules (tools, policies, system)' },
  ];
  if (run) {
    for (const f of run.files) {
      rawSteps.push({ category: 'configs', tokens: estTokens(f.content), label: f.path });
    }
    for (const ev of run.auditTrail.slice(0, 28)) {
      const cat: ContextCategoryId =
        ev.stage === 'correlate' || ev.stage === 'scan' ? 'findings' : ev.stage === 'verify_patch' ? 'diffs' : 'audit';
      rawSteps.push({
        category: cat,
        tokens: estTokens(ev.message) + 24,
        label: `${ev.stage}: ${ev.message.slice(0, 44)}`,
      });
    }
  }
  if (messageChars > 0) {
    const perMsg = Math.max(1, Math.ceil(counts.messages.tokens / Math.max(1, messageCount)));
    for (let i = 0; i < Math.min(messageCount, 12); i++) {
      rawSteps.push({ category: 'messages', tokens: perMsg, label: `Message #${i + 1}` });
    }
  }

  let running = 0;
  let peakStepTokens = 0;
  const timeline: ContextBarPoint[] = rawSteps.map((st, idx) => {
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
    budget: CONTEXT_BUDGET,
    used,
    pct: Math.min(100, (used / CONTEXT_BUDGET) * 100),
    sessionTokens,
    setupTokens,
    peakStepTokens,
    firstCumulative: timeline[0]?.cumulative ?? 0,
    lastCumulative: timeline[timeline.length - 1]?.cumulative ?? 0,
    categories,
    timeline,
    rawPayload: {
      note: 'Estimated token counts (~4 chars/token) from real active GateLoom session data.',
      budget: CONTEXT_BUDGET,
      usedEstTokens: used,
      sessionTokens,
      setupTokens,
      scanId: run?.id ?? null,
      categories,
      steps: timeline.length,
    },
  };
}
