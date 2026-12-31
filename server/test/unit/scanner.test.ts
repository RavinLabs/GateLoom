import assert from 'node:assert/strict';
import test from 'node:test';
import { verifyAuditChain } from '../../src/core/audit.js';
import { DEMO_PRESETS } from '../../src/core/demos.js';
import { parseGitHubRepoUrl } from '../../src/github/github.js';
import { executeScanPipeline } from '../../src/core/pipeline.js';
import { scanFile } from '../../src/scanner/index.js';

test('yaml AST LineCounter produces exact line numbers for workflow findings', () => {
  const wf = `name: Test\non:\n  push:\npermissions: write-all\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n`;
  const res = scanFile('.github/workflows/test.yml', wf);
  assert.equal(res.file.syntaxValid, true);

  const perms = res.findings.find((f) => f.ruleId === 'GH-002');
  assert.ok(perms, 'expected GH-002 finding');
  assert.equal(perms.line, 4);

  const unpinned = res.findings.find((f) => f.ruleId === 'GH-005');
  assert.ok(unpinned, 'expected GH-005 finding');
  assert.equal(unpinned.line, 9);
});

test('cross-file demo detects CF-001, CF-002, suppresses dev localhost DB port, and marks digests/SHAs manual_review', async () => {
  const preset = DEMO_PRESETS[0];
  const run = await executeScanPipeline('paste', preset.id, preset.files);

  assert.equal(run.auditChainValid, true);
  assert.equal(run.llmMode, 'deterministic_fallback');

  const cf001 = run.chains.find((c) => c.chainId === 'CF-001');
  assert.ok(cf001, 'expected CF-001 cross-file secret leak chain');
  assert.equal(cf001.status, 'mitigated_verified', 'CF-001 should be mitigated after verified patches');

  const cf002 = run.chains.find((c) => c.chainId === 'CF-002');
  assert.ok(cf002, 'expected CF-002 privileged CI -> root image chain');
  assert.equal(cf002.status, 'mitigated_verified');

  // Deterministic context exception (NOT LLM)
  const devPort = run.findings.find((f) => f.ruleId === 'DC-004');
  assert.ok(devPort, 'expected DC-004 finding');
  assert.equal(devPort.status, 'suppressed_context');
  assert.match(devPort.contextNote ?? '', /CTX-LOCAL-DEV/);

  // Never fabricates digests or Action SHAs
  const df002 = run.findings.find((f) => f.ruleId === 'DF-002');
  assert.equal(df002?.status, 'manual_review');
  const gh005 = run.findings.find((f) => f.ruleId === 'GH-005');
  assert.equal(gh005?.status, 'manual_review');

  // Unified diff produced and all passing patch attempts cleared targeted rules with 0 regressions
  assert.ok(run.combinedDiff.includes('--- a/.github/workflows/build-and-push.yml'));
  assert.ok(run.combinedDiff.includes('--- a/Dockerfile'));
  const passed = run.patchAttempts.filter((a) => a.verificationStatus === 'passed');
  assert.ok(passed.length >= 2);
  for (const p of passed) {
    assert.equal(p.parseOk, true);
    assert.equal(p.newRegressionRuleIds.length, 0);
  }
});

test('injection demo detects CF-003 and public DB port DC-004', async () => {
  const preset = DEMO_PRESETS[1];
  const run = await executeScanPipeline('paste', preset.id, preset.files);

  const cf003 = run.chains.find((c) => c.chainId === 'CF-003');
  assert.ok(cf003, 'expected CF-003 script injection chain');

  const dc001 = run.findings.find((f) => f.ruleId === 'DC-001');
  assert.equal(dc001?.status, 'manual_review', 'removing privileged: true must require manual review');

  const dc004 = run.findings.find((f) => f.ruleId === 'DC-004');
  assert.equal(dc004?.status, 'fixed_verified');
  assert.equal(run.auditChainValid, true);
});

test('audit chain detects tampering', async () => {
  const run = await executeScanPipeline('paste', DEMO_PRESETS[0].id, DEMO_PRESETS[0].files);
  assert.equal(verifyAuditChain(run.auditTrail), true);

  const tampered = run.auditTrail.map((e, i) => (i === 0 ? { ...e, message: 'tampered' } : e));
  assert.equal(verifyAuditChain(tampered), false);
});

test('parseGitHubRepoUrl rejects SSRF / non-GitHub URLs', () => {
  assert.deepEqual(parseGitHubRepoUrl('https://github.com/vercel/next.js'), { owner: 'vercel', repo: 'next.js' });
  assert.equal(parseGitHubRepoUrl('http://127.0.0.1:8080/owner/repo'), null);
  assert.equal(parseGitHubRepoUrl('https://evil.example/github.com/a/b'), null);
  assert.equal(parseGitHubRepoUrl('https://github.com/owner/repo/issues/1'), null);
});
