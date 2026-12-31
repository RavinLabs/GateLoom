import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../src/components/graph/blastGraphLayout.ts';
import type { CrossFileChain, Finding, GraphEdgeData, GraphNodeData } from '../../src/api/api.ts';

const finding: Finding = {
  id: 'f1',
  ruleId: 'GH-001',
  severity: 'high',
  filePath: '.github/workflows/ci.yml',
  line: 10,
  snippet: 'permissions: write-all',
  title: 'Overly broad permissions',
  description: 'Workflow grants write-all permissions.',
  status: 'fixed_verified',
  remediationHint: 'Restrict permissions.',
};

const chain: CrossFileChain = {
  chainId: 'CF-001',
  title: 'CI secret leak to container',
  severity: 'critical',
  status: 'open',
  explanation: 'Secret flows from workflow into Dockerfile.',
  links: [
    { filePath: '.github/workflows/ci.yml', line: 10, role: 'source', detail: 'Passes secret' },
    { filePath: 'Dockerfile', line: 4, role: 'sink', detail: 'ARG secret' },
  ],
};

const rawNodes: GraphNodeData[] = [
  { id: 'file:ci', kind: 'workflow', label: 'ci.yml', filePath: '.github/workflows/ci.yml', status: 'fixed_verified' },
  { id: 'file:df', kind: 'dockerfile', label: 'Dockerfile', filePath: 'Dockerfile', status: 'open' },
  { id: 'finding:f1', kind: 'finding', label: 'GH-001', filePath: '.github/workflows/ci.yml', line: 10, severity: 'high', status: 'fixed_verified' },
  { id: 'chain:CF-001', kind: 'chain', label: 'CF-001', severity: 'critical', status: 'open' },
];

const rawEdges: GraphEdgeData[] = [
  { id: 'e1', source: 'file:ci', target: 'finding:f1', label: 'contains' },
  { id: 'e2', source: 'finding:f1', target: 'chain:CF-001', label: 'triggers', animated: true },
];

describe('blastGraphLayout buildLayout', () => {
  it('lays out files, findings, and chains with edges and labels', () => {
    const res = buildLayout(
      rawNodes,
      rawEdges,
      null,
      'all',
      '',
      true,
      new Map([[finding.id, finding]]),
      new Map([[chain.chainId, chain]])
    );
    expect(res.visibleFileCount).toBe(2);
    expect(res.visibleFindingCount).toBe(1);
    expect(res.visibleChainCount).toBe(1);
    expect(res.edges).toHaveLength(2);
    expect(res.edges[0].label).toBe('contains');
    expect(res.edges[1].animated).toBe(true);
  });

  it('filters by status and search, and dims non-adjacent nodes on selection', () => {
    const filtered = buildLayout(
      rawNodes,
      rawEdges,
      null,
      'open',
      'nonexistent-query',
      false,
      new Map([[finding.id, finding]]),
      new Map([[chain.chainId, chain]])
    );
    expect(filtered.visibleFindingCount).toBe(0);
    expect(filtered.visibleChainCount).toBe(0);
    expect(filtered.edges).toHaveLength(0);

    const selected = buildLayout(
      rawNodes,
      rawEdges,
      'file:ci',
      'all',
      '',
      false,
      new Map([[finding.id, finding]]),
      new Map([[chain.chainId, chain]])
    );
    const dfNode = selected.nodes.find((n) => n.id === 'file:df');
    const findingNode = selected.nodes.find((n) => n.id === 'finding:f1');
    expect(dfNode?.data.dim).toBe(true);
    expect(findingNode?.data.dim).toBe(false);
    expect(selected.edges[1].animated).toBe(false);
  });
});
