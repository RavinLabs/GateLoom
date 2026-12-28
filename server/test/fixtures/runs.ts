import type { Finding, ScanRun, ScannedFile } from '../../src/types.js';

/** Minimal ScanRun factory for render/correlator unit tests (cast — only fields under test are set). */
export function fakeFile(pathName: string, content = '', patchedContent?: string): ScannedFile {
  return { path: pathName, kind: 'dockerfile', content, patchedContent, syntaxValid: true } as ScannedFile;
}

export function fakeFinding(partial: Partial<Finding>): Finding {
  return {
    id: 'GH-001:x.yml:1',
    ruleId: 'GH-001',
    severity: 'high',
    filePath: 'x.yml',
    line: 1,
    snippet: 'x',
    title: 'test finding',
    description: 'desc',
    status: 'open',
    remediationHint: 'fix it',
    ...partial,
  } as Finding;
}

export function fakeRun(overrides: Partial<ScanRun> = {}): ScanRun {
  return {
    id: 'faketest',
    sourceType: 'paste',
    sourceRef: 'test',
    llmMode: 'deterministic_fallback',
    status: 'completed',
    createdAt: '2026-12-28T00:00:00.000Z',
    completedAt: '2026-12-28T00:00:01.000Z',
    files: [],
    findings: [],
    chains: [],
    graph: { nodes: [], edges: [] },
    patchAttempts: [],
    agents: [],
    combinedDiff: '',
    auditTrail: [],
    auditChainValid: true,
    summary: {
      totalFiles: 0,
      totalFindings: 0,
      suppressedByContext: 0,
      fixedVerified: 0,
      manualReview: 0,
      openFindings: 0,
      crossFileChains: 0,
      mitigatedChains: 0,
      checksPerformed: [],
      disclaimer: 'test',
    },
    ...overrides,
  } as ScanRun;
}
