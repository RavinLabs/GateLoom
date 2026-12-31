import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPostureFindings, scanAppSecurityFiles } from '../../src/scanner/sast/appSecurityCode.js';
import { postureSnapshotToFindings } from '../../src/scanner/posture/repoPosture.js';

test('scanAppSecurityFiles flags TLS disable, eval, wildcard CORS, and redacts secrets', () => {
  const fakeSecret = 'sk-1234567890abcdef1234567890';
  const findings = scanAppSecurityFiles([
    {
      path: 'src/middleware.ts',
      content: [
        'const agent = { rejectUnauthorized: false };',
        'const res = eval(userInput);',
        `const apiKey = "${fakeSecret}";`,
        "headers.set('Access-Control-Allow-Origin', '*');",
      ].join('\n'),
    },
  ]);
  const ids = new Set(findings.map((f) => f.ruleId));
  assert.ok(ids.has('APP-TLS-DISABLED'));
  assert.ok(ids.has('APP-EVAL'));
  assert.ok(ids.has('APP-SECRET-LITERAL'));
  assert.ok(ids.has('APP-CORS-WILDCARD'));
  const secretFinding = findings.find((f) => f.ruleId === 'APP-SECRET-LITERAL')!;
  assert.equal(secretFinding.snippet, '[redacted potential secret]');
  assert.ok(!secretFinding.snippet.includes(fakeSecret));
});

test('buildPostureFindings emits GOV-NO-CI and GOV-NO-CODEOWNERS when absent', () => {
  const findings = buildPostureFindings({
    totalTreeFiles: 100,
    scannedFiles: 12,
    hasCiWorkflows: false,
    hasCodeowners: false,
    hasSecurityPolicy: true,
    hasLockfile: true,
    detectedStacks: ['TypeScript'],
  });
  assert.deepEqual(
    findings.map((f) => f.ruleId),
    ['GOV-NO-CI', 'GOV-NO-CODEOWNERS'],
  );
});

test('postureSnapshotToFindings flags unprotected branch and disabled secret scanning', () => {
  const findings = postureSnapshotToFindings(
    {
      branchProtected: false,
      requiredChecksEnabled: false,
      dependabotAlertsEnabled: true,
      secretScanningEnabled: false,
    },
    'main',
  );
  assert.deepEqual(
    findings.map((f) => f.ruleId),
    ['GOV-BRANCH-UNPROTECTED', 'GOV-SECRET-SCAN-OFF'],
  );
});
