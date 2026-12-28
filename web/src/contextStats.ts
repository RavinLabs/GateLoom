import type { ScanRun } from '../api.ts';

export type ContextCategoryId = 'configs' | 'findings' | 'diffs' | 'audit' | 'messages' | 'system';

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
  label: string;
}

export interface ContextStats {
  budget: number;
  used: number;
  pct: number;
  categories: ContextCategory[];
  timeline: ContextBarPoint[];
  rawPayload: unknown;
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

/**
 * Computes real estimated token usage from the active GateLoom scan and composer messages
 * using ~4 chars/token approximation (clearly labeled as estimated).
 */
export function computeContextStats(
  run: ScanRun | null,
  messageCount: number,
  messageChars: number
): ContextStats {
  const configsText = run ? run.files.map((f) => f.content).join('\n') : '';
  const findingsText = run ? JSON.stringify({ findings: run.findings, chains: run.chains }) : '';
  const diffsText = run ? run.combinedDiff : '';
  const auditText = run ? JSON.stringify(run.auditTrail) : '';
  const systemText = 'GateLoom deterministic YAML AST + Dockerfile rules + cross-file correlator (CF-001..003) + advisory contract.';

  const counts: Record<ContextCategoryId, { label: string; color: string; tokens: number; detail: string }> = {
    configs: {
      label: 'Config files',
      color: '#4ade80',
      tokens: estTokens(configsText),
      detail: run ? `${run.files.length} file(s)` : '0 files',
    },
    findings: {
      label: 'Findings & chains',
      color: '#fbbf24',
      tokens: estTokens(findingsText),
      detail: run ? `${run.findings.length} finding(s) · ${run.chains.length} chain(s)` : 'none',
    },
    diffs: {
      label: 'Patch diffs',
      color: '#a78bfa',
      tokens: estTokens(diffsText),
      detail: run ? `${run.patchAttempts.length} attempt(s)` : 'none',
    },
    audit: {
      label: 'Audit trail',
      color: '#7dd3fc',
      tokens: estTokens(auditText),
      detail: run ? `${run.auditTrail.length} event(s)` : '0 events',
    },
    messages: {
      label: 'Messages',
      color: '#94a3b8',
      tokens: messageChars > 0 ? Math.max(1, Math.ceil(messageChars / 4)) : 0,
      detail: `${messageCount} msg(s)`,
    },
    system: {
      label: 'Rules & system',
      color: '#64748b',
      tokens: estTokens(systemText) + 180,
      detail: 'Core policy',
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
    }))
    .sort((a, b) => b.tokens - a.tokens);

  // Build real chronological step bars from scan files, findings, patches, and audit events
  const timeline: ContextBarPoint[] = [];
  let step = 1;
  timeline.push({ step: step++, category: 'system', tokens: counts.system.tokens, label: 'Rules & system' });
  if (run) {
    for (const f of run.files) {
      timeline.push({ step: step++, category: 'configs', tokens: estTokens(f.content), label: f.path });
    }
    for (const ev of run.auditTrail.slice(0, 24)) {
      const cat: ContextCategoryId =
        ev.stage === 'correlate' || ev.stage === 'scan' ? 'findings' : ev.stage === 'verify_patch' ? 'diffs' : 'audit';
      timeline.push({ step: step++, category: cat, tokens: estTokens(ev.message) + 24, label: `${ev.stage}: ${ev.message.slice(0, 40)}` });
    }
  }
  if (messageChars > 0) {
    const perMsg = Math.max(1, Math.ceil(counts.messages.tokens / Math.max(1, messageCount)));
    for (let i = 0; i < Math.min(messageCount, 12); i++) {
      timeline.push({ step: step++, category: 'messages', tokens: perMsg, label: `Message #${i + 1}` });
    }
  }

  return {
    budget: CONTEXT_BUDGET,
    used,
    pct: Math.min(100, (used / CONTEXT_BUDGET) * 100),
    categories,
    timeline,
    rawPayload: {
      note: 'Estimated token counts (~4 chars/token) from real active GateLoom session data.',
      budget: CONTEXT_BUDGET,
      usedEstTokens: used,
      scanId: run?.id ?? null,
      categories,
      steps: timeline.length,
    },
  };
}
