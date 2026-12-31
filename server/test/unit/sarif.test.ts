import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSarifReport } from '../../src/scanner/posture/sarif.js';
import type { ScanRun } from '../../src/types.js';

test('buildSarifReport outputs valid SARIF 2.1.0 with rules and exact locations', () => {
  const run = {
    id: 'test1234',
    findings: [
      {
        id: 'f1',
        ruleId: 'OSV-CVE',
        severity: 'high',
        filePath: 'package-lock.json',
        line: 42,
        snippet: 'zod@3.25.76',
        title: 'Vulnerable npm dependency: zod@3.25.76',
        description: 'Known advisory.',
        status: 'manual_review',
        remediationHint: 'Upgrade zod.',
      },
      {
        id: 'f2',
        ruleId: 'GOV-NO-CODEOWNERS',
        severity: 'low',
        filePath: '.github/CODEOWNERS',
        line: 1,
        snippet: 'missing',
        title: 'Missing CODEOWNERS',
        description: 'No reviewer ownership.',
        status: 'manual_review',
        remediationHint: 'Add CODEOWNERS.',
      },
    ],
  } as unknown as ScanRun;

  const sarif = buildSarifReport(run) as {
    version: string;
    runs: Array<{
      tool: { driver: { name: string; rules: Array<{ id: string }> } };
      results: Array<{ ruleId: string; level: string; locations: Array<{ physicalLocation: { artifactLocation: { uri: string }; region: { startLine: number } } }> }>;
    }>;
  };
  assert.equal(sarif.version, '2.1.0');
  assert.equal(sarif.runs[0].tool.driver.name, 'GateLoom');
  assert.equal(sarif.runs[0].tool.driver.rules.length, 2);
  assert.equal(sarif.runs[0].results[0].level, 'error');
  assert.equal(sarif.runs[0].results[0].locations[0].physicalLocation.artifactLocation.uri, 'package-lock.json');
  assert.equal(sarif.runs[0].results[0].locations[0].physicalLocation.region.startLine, 42);
  assert.equal(sarif.runs[0].results[1].level, 'note');
});
