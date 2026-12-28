import { describe, expect, it } from 'vitest';
import type { ScanRun } from '../src/api.ts';
import { computeContextStats, formatTokens } from '../src/contextStats.ts';

function fakeRun(): ScanRun {
  return {
    id: 'ctx1',
    sourceType: 'paste',
    sourceRef: 'test',
    llmMode: 'deterministic_fallback',
    createdAt: '2026-12-28T00:00:00.000Z',
    files: [{ path: 'Dockerfile', kind: 'dockerfile', content: 'FROM node\n'.repeat(20), syntaxValid: true }],
    findings: [
      {
        id: 'DF-001:Dockerfile:2', ruleId: 'DF-001', severity: 'high', filePath: 'Dockerfile', line: 2,
        snippet: 'USER root', title: 'root user', description: 'd', status: 'open', remediationHint: 'fix',
      } as ScanRun['findings'][number],
    ],
    chains: [],
    graph: { nodes: [], edges: [] },
    patchAttempts: [],
    agents: [],
    combinedDiff: '',
    auditTrail: [],
    auditChainValid: true,
    summary: {
      totalFiles: 1, totalFindings: 1, suppressedByContext: 0, fixedVerified: 0,
      manualReview: 0, openFindings: 1, crossFileChains: 0, mitigatedChains: 0,
      checksPerformed: [], disclaimer: '',
    },
  } as ScanRun;
}

describe('computeContextStats', () => {
  it('estimates categories from a real run shape', () => {
    const stats = computeContextStats(fakeRun(), 2, 40);
    expect(stats.budget).toBe(128_000);
    expect(stats.used).toBeGreaterThan(0);
    expect(stats.pct).toBeGreaterThan(0);
    expect(stats.pct).toBeLessThanOrEqual(100);
    const configs = stats.categories.find((c) => c.id === 'configs');
    expect(configs?.tokens).toBeGreaterThan(0);
    expect(configs?.detail).toMatch(/1 file/);
  });

  it('handles the null-run case without crashing', () => {
    const stats = computeContextStats(null, 0, 0);
    expect(stats.used).toBeGreaterThan(0); // system prompt estimate
    expect(stats.categories.find((c) => c.id === 'configs')?.tokens).toBe(0);
  });
});

describe('formatTokens', () => {
  it('formats k/M suffixes', () => {
    expect(formatTokens(500)).toBe('500');
    expect(formatTokens(1_500_000)).toBe('1.50M');
    expect(formatTokens(12_000)).toBe('12k');
  });
});
