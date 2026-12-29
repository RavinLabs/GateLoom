import { describe, expect, it } from 'vitest';
import type { ScanRun } from '../src/api.ts';
import { computeContextStats, formatTokens, inferModelContextBudget } from '../src/contextStats.ts';

function fakeRun(auditCount = 0): ScanRun {
  return {
    id: 'ctx1',
    sourceType: 'paste',
    sourceRef: 'test',
    llmMode: 'deterministic_fallback',
    createdAt: '2026-12-28T00:00:00.000Z',
    files: [{ path: 'Dockerfile', kind: 'dockerfile', content: 'FROM node\n'.repeat(20), syntaxValid: true }],
    findings: [],
    chains: [],
    graph: { nodes: [], edges: [] },
    patchAttempts: [],
    agents: [],
    combinedDiff: '',
    auditTrail: Array.from({ length: auditCount }, (_, i) => ({
      index: i,
      stage: 'scan',
      message: `Checked file ${i} across security ruleset`,
      ts: '2026-12-28T00:00:00.000Z',
      prevHash: '0'.repeat(64),
      hash: '1'.repeat(64),
    })) as ScanRun['auditTrail'],
    auditChainValid: true,
    summary: {
      totalFiles: 1, totalFindings: 0, suppressedByContext: 0, fixedVerified: 0,
      manualReview: 0, openFindings: 0, crossFileChains: 0, mitigatedChains: 0,
      checksPerformed: [], disclaimer: '',
    },
  } as ScanRun;
}

describe('computeContextStats', () => {
  it('guarantees timeline total matches header used total even with 60 audit events', () => {
    const stats = computeContextStats(fakeRun(60), 2, 40);
    expect(stats.lastCumulative).toBe(stats.used);
    expect(stats.timeline.reduce((s, p) => s + p.tokens, 0)).toBe(stats.used);
    expect(stats.sessionTokens + stats.setupTokens).toBe(stats.used);
  });

  it('reports exactly 0 tokens for empty findings/chains, diffs, and audit trail', () => {
    const stats = computeContextStats(fakeRun(0), 0, 0);
    expect(stats.categories.find((c) => c.id === 'findings')?.tokens).toBe(0);
    expect(stats.categories.find((c) => c.id === 'diffs')?.tokens).toBe(0);
    expect(stats.categories.find((c) => c.id === 'audit')?.tokens).toBe(0);
    expect(stats.categories.find((c) => c.id === 'messages')?.tokens).toBe(0);
  });

  it('uses live toolMeta counts and model context window when provided', () => {
    const stats = computeContextStats(fakeRun(2), 1, 20, {
      model: 'claude-sonnet-4',
      toolMeta: {
        toolCount: 27,
        toolSchemaChars: 4000,
        systemPromptChars: 400,
        categoryCount: 8,
        rulesChars: 240,
      },
      liveUsage: { promptTokens: 1200, completionTokens: 300, reasoningTokens: 0, totalTokens: 1500, steps: 2 },
    });
    expect(stats.budget).toBe(200_000);
    expect(stats.isLiveUsage).toBe(true);
    expect(stats.categories.find((c) => c.id === 'tools')?.detail).toBe('27 tools');
    expect(stats.categories.find((c) => c.id === 'tools')?.tokens).toBe(1000);
    expect(stats.categories.find((c) => c.id === 'system')?.tokens).toBe(100);
    expect(stats.categories.find((c) => c.id === 'rules')?.tokens).toBe(60);
    expect(stats.lastCumulative).toBe(stats.used);
  });

  it('handles the null-run case without crashing', () => {
    const stats = computeContextStats(null, 0, 0);
    expect(stats.used).toBeGreaterThan(0);
    expect(stats.categories.find((c) => c.id === 'configs')?.tokens).toBe(0);
    expect(stats.lastCumulative).toBe(stats.used);
  });
});

describe('inferModelContextBudget', () => {
  it('resolves known model context windows accurately', () => {
    expect(inferModelContextBudget('gemini-2.5-pro')).toBe(1_000_000);
    expect(inferModelContextBudget('gpt-4.1')).toBe(1_000_000);
    expect(inferModelContextBudget('claude-sonnet-4')).toBe(200_000);
    expect(inferModelContextBudget('deepseek-chat')).toBe(64_000);
    expect(inferModelContextBudget('llama3.2')).toBe(32_000);
    expect(inferModelContextBudget('custom-unknown')).toBe(128_000);
  });
});

describe('formatTokens', () => {
  it('formats k/M suffixes', () => {
    expect(formatTokens(500)).toBe('500');
    expect(formatTokens(1_500_000)).toBe('1.50M');
    expect(formatTokens(12_000)).toBe('12k');
  });
});
