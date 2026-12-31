import assert from 'node:assert/strict';
import test from 'node:test';
import { isValidImageRef, parseTrivyJson, scanContainerImage } from '../../src/scanner/ci-containers/containerImageScan.js';

test('isValidImageRef accepts normal refs and rejects shell injection flags', () => {
  assert.equal(isValidImageRef('node:22-alpine'), true);
  assert.equal(isValidImageRef('ghcr.io/ravinlabs/gateloom:latest'), true);
  assert.equal(isValidImageRef('nginx@sha256:abcdef012345'), true);
  assert.equal(isValidImageRef('--flag'), false);
  assert.equal(isValidImageRef('node:22; rm -rf /'), false);
});

test('parseTrivyJson extracts normalized OS and library CVEs', () => {
  const sample = JSON.stringify({
    Results: [
      {
        Target: 'node:22-alpine (alpine 3.20)',
        Vulnerabilities: [
          {
            VulnerabilityID: 'CVE-2025-1234',
            PkgName: 'openssl',
            InstalledVersion: '3.3.0',
            FixedVersion: '3.3.2',
            Severity: 'HIGH',
            Title: 'OpenSSL issue',
          },
        ],
      },
    ],
  });
  const vulns = parseTrivyJson(sample, 'node:22-alpine');
  assert.equal(vulns.length, 1);
  assert.equal(vulns[0].id, 'CVE-2025-1234');
  assert.equal(vulns[0].severity, 'high');
  assert.equal(vulns[0].fixedVersion, '3.3.2');
});

test('scanContainerImage runs honestly and flags unpinned/latest/EOL base images when Trivy absent', () => {
  const prevPath = process.env.PATH;
  process.env.PATH = '';
  try {
    const report = scanContainerImage('node:18-alpine');
    assert.equal(report.engine, 'base-image-static-fallback');
    assert.ok(report.findings.some((f) => f.ruleId === 'IMG-UNPINNED-DIGEST'));
    assert.ok(report.findings.some((f) => f.ruleId === 'IMG-OLD-BASE'));
    assert.ok(report.honestScope.length > 0);
  } finally {
    process.env.PATH = prevPath;
  }
});
