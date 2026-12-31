import { describe, expect, it } from 'vitest';
import type { ScanRun } from '../../src/api/api.ts';
import {
  findingCountByFile,
  findingLinesByFile,
  githubFileUrl,
  groupFilesByDirectory,
} from '../../src/lib/rightSidebarUtils.ts';

function fakeRun(partial: Partial<ScanRun>): ScanRun {
  return {
    id: 't1',
    sourceType: 'github',
    sourceRef: 'https://github.com/o/r',
    llmMode: 'deterministic_fallback',
    createdAt: '2026-12-28T00:00:00.000Z',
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
      totalFiles: 0, totalFindings: 0, suppressedByContext: 0, fixedVerified: 0,
      manualReview: 0, openFindings: 0, crossFileChains: 0, mitigatedChains: 0,
      checksPerformed: [], disclaimer: '',
    },
    ...partial,
  } as ScanRun;
}

const file = (path: string) => ({ path, kind: 'dockerfile', content: '', syntaxValid: true });
const finding = (filePath: string, line: number) =>
  ({
    id: `${filePath}:${line}`, ruleId: 'GH-001', severity: 'high', filePath, line,
    snippet: '', title: 't', description: '', status: 'open', remediationHint: '',
  }) as ScanRun['findings'][number];

describe('groupFilesByDirectory', () => {
  it('groups by directory with root files under "."', () => {
    const run = fakeRun({
      files: [
        file('Dockerfile'),
        file('.github/workflows/ci.yml'),
        file('.github/workflows/build.yml'),
        file('src/app.yml'),
      ],
    });
    const groups = groupFilesByDirectory(run);
    expect(groups.map((g) => g.dir)).toEqual(['.', '.github/workflows', 'src']);
    expect(groups[1].files).toHaveLength(2);
  });
});

describe('finding maps', () => {
  it('collects lines and counts per file', () => {
    const run = fakeRun({
      findings: [finding('a.yml', 3), finding('a.yml', 9), finding('b.yml', 1)],
    });
    expect([...(findingLinesByFile(run).get('a.yml') ?? [])]).toEqual([3, 9]);
    expect(findingCountByFile(run).get('a.yml')).toBe(2);
    expect(findingCountByFile(run).get('b.yml')).toBe(1);
  });
});

describe('githubFileUrl', () => {
  it('builds blob URLs for repo scans and null otherwise', () => {
    expect(githubFileUrl('https://github.com/o/r', 'Dockerfile')).toBe('https://github.com/o/r/blob/HEAD/Dockerfile');
    expect(githubFileUrl('local:/tmp/x', 'Dockerfile')).toBeNull();
    expect(githubFileUrl('https://example.com/o/r', 'Dockerfile')).toBeNull();
  });
});
