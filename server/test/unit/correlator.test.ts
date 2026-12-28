import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBlastRadiusGraph, buildCrossFileChains } from '../../src/graph/index.js';
import { scanFile } from '../../src/scanner/index.js';
import { CROSS_FILE_LEAK_FILES } from '../fixtures/configs.js';
import { fakeFinding, fakeRun } from '../fixtures/runs.js';

test('CF-001: workflow secret build-arg joined to Dockerfile ARG/ENV by name', () => {
  const files = CROSS_FILE_LEAK_FILES.map((f) => scanFile(f.path, f.content).file);
  const findings = CROSS_FILE_LEAK_FILES.flatMap((f) => scanFile(f.path, f.content).findings);
  const chains = buildCrossFileChains(files, findings);
  const cf001 = chains.find((c) => c.chainId === 'CF-001');
  assert.ok(cf001, `expected CF-001, got ${chains.map((c) => c.chainId).join(',')}`);
  assert.equal(cf001.links[0].role, 'source');
  assert.ok(cf001.links.some((l) => l.role === 'sink'));
  assert.ok(cf001.relatedFindingIds.length >= 2);
});

test('correlator: unpaired build-arg name produces no CF-001', () => {
  const files = CROSS_FILE_LEAK_FILES.map((f) => scanFile(f.path, f.content).file);
  const findings = CROSS_FILE_LEAK_FILES.flatMap((f) =>
    scanFile(f.path, f.content).findings.map((x) =>
      x.ruleId === 'DF-003' ? { ...x, meta: { ...x.meta, argName: 'OTHER_TOKEN' } } : x
    )
  );
  const chains = buildCrossFileChains(files, findings);
  assert.equal(chains.some((c) => c.chainId === 'CF-001'), false);
});

test('correlator: chain status mitigated_verified only when every related finding is fixed', () => {
  const files = CROSS_FILE_LEAK_FILES.map((f) => scanFile(f.path, f.content).file);
  const base = CROSS_FILE_LEAK_FILES.flatMap((f) => scanFile(f.path, f.content).findings);
  const fixedIds = new Set(base.filter((f) => f.ruleId === 'GH-006' || f.ruleId === 'DF-003').map((f) => f.id));
  const findings = base.map((f) => (fixedIds.has(f.id) ? { ...f, status: 'fixed_verified' as const } : f));
  const chains = buildCrossFileChains(files, findings);
  const cf001 = chains.find((c) => c.chainId === 'CF-001');
  assert.equal(cf001?.status, 'mitigated_verified');
});

test('graph builder: nodes for files/findings/chains with file->finding edges', () => {
  const files = CROSS_FILE_LEAK_FILES.map((f) => scanFile(f.path, f.content).file);
  const findings = CROSS_FILE_LEAK_FILES.flatMap((f) => scanFile(f.path, f.content).findings);
  const chains = buildCrossFileChains(files, findings);
  const graph = buildBlastRadiusGraph(files, findings, chains);
  assert.ok(graph.nodes.some((n) => n.kind === 'workflow'));
  assert.ok(graph.nodes.some((n) => n.kind === 'finding'));
  assert.ok(graph.edges.length > 0);
  const finding = fakeFinding({});
  void finding;
  const run = fakeRun({});
  assert.equal(run.findings.length, 0);
});
