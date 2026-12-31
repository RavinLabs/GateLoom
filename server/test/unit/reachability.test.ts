import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeDependencyReachability, normalizePackageName } from '../../src/scanner/sast/reachability.js';
import type { Finding } from '../../src/types.js';

function cve(pkg: string, version: string, ecosystem = 'npm'): Finding {
  return {
    id: `osv-${ecosystem}-${pkg}-${version}`,
    ruleId: 'OSV-CVE',
    severity: 'medium',
    filePath: 'package-lock.json',
    line: 1,
    snippet: `${pkg}@${version}`,
    title: `Vulnerable ${pkg}`,
    description: 'Known advisory',
    remediationHint: 'Upgrade',
    status: 'manual_review',
    meta: { ecosystem, package: pkg, version },
  };
}

test('normalizePackageName handles scoped, subpath, and ignores relative/node builtins', () => {
  assert.equal(normalizePackageName('zod'), 'zod');
  assert.equal(normalizePackageName('lodash/merge'), 'lodash');
  assert.equal(normalizePackageName('@openuidev/react-lang/sub'), '@openuidev/react-lang');
  assert.equal(normalizePackageName('./local'), null);
  assert.equal(normalizePackageName('node:fs'), null);
});

test('analyzeDependencyReachability classifies reachable, imported, and unreachable CVEs accurately', () => {
  const sources = [
    {
      path: 'src/validate.ts',
      content: `import { z } from 'zod';\nexport const schema = z.object({ name: z.string() });\n`,
    },
    {
      path: 'src/unused.ts',
      content: `import { parsePatch } from 'diff';\nexport type P = typeof parsePatch;\n`,
    },
  ];
  const report = analyzeDependencyReachability(sources, [
    cve('zod', '3.25.76'),
    cve('diff', '7.0.0'),
    cve('katex', '0.16.47'),
  ]);

  assert.equal(report.filesAnalyzed, 2);
  assert.equal(report.reachable, 1);
  assert.equal(report.imported, 1);
  assert.equal(report.unreachable, 1);
  assert.equal(report.results.find((r) => r.packageName === 'zod')?.status, 'reachable');
  assert.equal(report.results.find((r) => r.packageName === 'diff')?.status, 'imported');
  assert.equal(report.results.find((r) => r.packageName === 'katex')?.status, 'unreachable');
});

test('analyzeDependencyReachability returns honest unknown when zero source files are available', () => {
  const report = analyzeDependencyReachability([], [cve('zod', '3.25.76')]);
  assert.equal(report.filesAnalyzed, 0);
  assert.equal(report.unknown, 1);
  assert.equal(report.unreachable, 0);
  assert.equal(report.results[0].status, 'unknown');
});

test('analyzeDependencyReachability detects Python imports and calls', () => {
  const sources = [
    {
      path: 'app.py',
      content: `import requests\nresp = requests.get("https://example.com")\n`,
    },
  ];
  const report = analyzeDependencyReachability(sources, [cve('requests', '2.31.0', 'PyPI')]);
  assert.equal(report.reachable, 1);
  assert.equal(report.results[0].status, 'reachable');
});
