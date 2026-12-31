import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PR_GATE_MARKER,
  evaluatePrGate,
  parseChangedLinesFromDiff,
  postGitHubCheckRun,
  upsertStickyPrComment,
} from '../../src/github/githubPrGate.js';
import type { ScanRun } from '../../src/types.js';

function makeRun(overrides: Partial<ScanRun> = {}): ScanRun {
  return {
    id: 'prgate01',
    sourceType: 'github',
    sourceRef: 'https://github.com/RavinLabs/Demo',
    llmMode: 'deterministic_fallback',
    status: 'completed',
    createdAt: '2026-12-30T00:00:00.000Z',
    completedAt: '2026-12-30T00:00:01.000Z',
    files: [],
    findings: [
      {
        id: 'f-new',
        ruleId: 'DF-001',
        severity: 'high',
        filePath: 'Dockerfile',
        line: 5,
        snippet: 'USER root',
        title: 'Container runs as root',
        description: 'Running as root expands blast radius.',
        remediationHint: 'Add USER node',
        status: 'manual_review',
      },
      {
        id: 'f-old',
        ruleId: 'GOV-NO-CODEOWNERS',
        severity: 'low',
        filePath: '.github/CODEOWNERS',
        line: 1,
        snippet: 'missing',
        title: 'Missing CODEOWNERS file',
        description: 'No code owners configured.',
        remediationHint: 'Add .github/CODEOWNERS',
        status: 'manual_review',
      },
    ],
    chains: [],
    graph: { nodes: [], edges: [] },
    patchAttempts: [],
    agents: [],
    combinedDiff: '',
    auditTrail: [
      {
        seq: 1,
        timestamp: '2026-12-30T00:00:01.000Z',
        stage: 'complete',
        actor: 'system',
        message: 'ok',
        prevHash: '0'.repeat(64),
        hash: 'abc123def4567890'.repeat(4),
      },
    ],
    auditChainValid: true,
    summary: {
      totalFiles: 12,
      totalFindings: 2,
      suppressedByContext: 0,
      fixedVerified: 0,
      manualReview: 2,
      openFindings: 0,
      crossFileChains: 0,
      mitigatedChains: 0,
      checksPerformed: ['Repository coverage: 12/40 tree files · stacks=[Node.js] · CI=yes · CODEOWNERS=no'],
      disclaimer: 'Static verification only.',
    },
    ...overrides,
  };
}

test('parseChangedLinesFromDiff extracts added/modified lines per file', () => {
  const diff = [
    'diff --git a/Dockerfile b/Dockerfile',
    '--- a/Dockerfile',
    '+++ b/Dockerfile',
    '@@ -3,3 +3,4 @@',
    ' FROM node:22-alpine',
    '-USER app',
    '+USER root',
    '+EXPOSE 3000',
    ' CMD ["node", "index.js"]',
  ].join('\n');

  const map = parseChangedLinesFromDiff(diff);
  assert.ok(map.has('Dockerfile'));
  const lines = [...map.get('Dockerfile')!].sort((a, b) => a - b);
  assert.deepEqual(lines, [4, 5]);
});

test('evaluatePrGate blocks only PR-introduced findings >= failOn and separates backlog', () => {
  const run = makeRun();
  const changed = new Map<string, Set<number>>([['Dockerfile', new Set([5])]]);

  const evalHigh = evaluatePrGate(run, changed, 'high');
  assert.equal(evalHigh.conclusion, 'failure');
  assert.equal(evalHigh.prIntroduced.length, 1);
  assert.equal(evalHigh.prIntroduced[0].ruleId, 'DF-001');
  assert.equal(evalHigh.preExisting.length, 1);
  assert.equal(evalHigh.annotations.length, 1);
  assert.equal(evalHigh.annotations[0].annotation_level, 'failure');
  assert.equal(evalHigh.annotations[0].start_line, 5);
  assert.ok(evalHigh.commentMarkdown.includes(PR_GATE_MARKER));
  assert.ok(evalHigh.summaryMarkdown.includes('12/40 tree files'));

  const evalCrit = evaluatePrGate(run, changed, 'critical');
  assert.equal(evalCrit.conclusion, 'neutral');
});

test('evaluatePrGate returns success when PR touches only clean files', () => {
  const run = makeRun();
  const changed = new Map<string, Set<number>>([['README.md', new Set([1, 2])]]);
  const res = evaluatePrGate(run, changed, 'high');
  assert.equal(res.conclusion, 'success');
  assert.equal(res.prIntroduced.length, 0);
  assert.equal(res.preExisting.length, 2);
});

test('postGitHubCheckRun posts completed check run with inline annotations', async () => {
  const origFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedBody: Record<string, unknown> = {};
  try {
    globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedBody = JSON.parse(String(init?.body ?? '{}'));
      return new Response(JSON.stringify({ id: 99, html_url: 'https://github.com/check/99' }), { status: 201 });
    }) as typeof fetch;

    const evaluation = evaluatePrGate(makeRun(), new Map([['Dockerfile', new Set([5])]]), 'high');
    const cr = await postGitHubCheckRun({ owner: 'RavinLabs', repo: 'Demo', headSha: 'deadbeef', evaluation, token: 'tok' });
    assert.equal(cr.id, 99);
    assert.equal(cr.conclusion, 'failure');
    assert.ok(capturedUrl.endsWith('/repos/RavinLabs/Demo/check-runs'));
    assert.equal(capturedBody.conclusion, 'failure');
    assert.equal(capturedBody.head_sha, 'deadbeef');
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('upsertStickyPrComment updates existing GateLoom comment via PATCH instead of duplicating', async () => {
  const origFetch = globalThis.fetch;
  const methods: string[] = [];
  try {
    globalThis.fetch = (async (_url: string | URL, init?: RequestInit) => {
      const method = (init?.method ?? 'GET').toUpperCase();
      methods.push(method);
      if (method === 'GET') {
        return new Response(
          JSON.stringify([{ id: 777, body: `${PR_GATE_MARKER}\nold body` }]),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ id: 777, html_url: 'https://github.com/comment/777' }), { status: 200 });
    }) as typeof fetch;

    const res = await upsertStickyPrComment({
      owner: 'RavinLabs',
      repo: 'Demo',
      prNumber: 42,
      body: `${PR_GATE_MARKER}\nnew body`,
      token: 'tok',
    });
    assert.equal(res.id, 777);
    assert.equal(res.updated, true);
    assert.deepEqual(methods, ['GET', 'PATCH']);
  } finally {
    globalThis.fetch = origFetch;
  }
});
