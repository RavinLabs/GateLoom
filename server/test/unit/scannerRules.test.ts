import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scanFile } from '../../src/scanner/index.js';
import { runPatchAndVerifyLoop } from '../../src/patcher/index.js';
import {
  INSECURE_COMPOSE,
  INSECURE_DOCKERFILE,
  INSECURE_WORKFLOW,
  LOCALHOST_DEV_COMPOSE,
  SECRET_BUILD_ARG_WORKFLOW,
  SECURE_COMPOSE,
  SECURE_DOCKERFILE,
  SECURE_WORKFLOW,
  WRITE_ALL_WORKFLOW,
} from '../fixtures/configs.js';

function ruleIds(pathName: string, content: string): string[] {
  return scanFile(pathName, content).findings.map((f) => f.ruleId);
}

test('workflow rules: missing permissions GH-001, write-all GH-002, unpinned GH-005', () => {
  const insecure = ruleIds('.github/workflows/ci.yml', INSECURE_WORKFLOW);
  assert.ok(insecure.includes('GH-001'), insecure.join(','));
  assert.ok(insecure.includes('GH-005'), insecure.join(','));
  assert.ok(ruleIds('.github/workflows/ci.yml', WRITE_ALL_WORKFLOW).includes('GH-002'));
});

test('workflow rule GH-006: secret passed as docker build-arg', () => {
  const ids = ruleIds('.github/workflows/build.yml', SECRET_BUILD_ARG_WORKFLOW);
  assert.ok(ids.includes('GH-006'), ids.join(','));
});

test('secure workflow produces zero findings', () => {
  assert.deepEqual(ruleIds('.github/workflows/ci.yml', SECURE_WORKFLOW), []);
});

test('dockerfile rules: DF-002 unpinned, DF-003 secret ARG/ENV, DF-006 chmod, DF-001 root', () => {
  const ids = ruleIds('Dockerfile', INSECURE_DOCKERFILE);
  for (const expected of ['DF-001', 'DF-002', 'DF-003', 'DF-006']) {
    assert.ok(ids.includes(expected), `${expected} missing in ${ids.join(',')}`);
  }
});

test('secure Dockerfile produces zero findings', () => {
  assert.deepEqual(ruleIds('Dockerfile', SECURE_DOCKERFILE), []);
});

test('compose rules: DC-001 privileged, DC-002 docker.sock, DC-004 public DB port', () => {
  const ids = ruleIds('docker-compose.yml', INSECURE_COMPOSE);
  for (const expected of ['DC-001', 'DC-002', 'DC-004']) {
    assert.ok(ids.includes(expected), `${expected} missing in ${ids.join(',')}`);
  }
});

test('compose context rule: localhost DB port in dev override is suppressed, not open', () => {
  const res = scanFile('docker-compose.dev.yml', LOCALHOST_DEV_COMPOSE);
  const dc = res.findings.filter((f) => f.ruleId === 'DC-004');
  assert.equal(dc.length, 1);
  assert.equal(dc[0].status, 'suppressed_context');
});

test('secure compose produces zero open findings', () => {
  const res = scanFile('docker-compose.yml', SECURE_COMPOSE);
  assert.equal(res.findings.filter((f) => f.status === 'open').length, 0);
});

test('patch loop: GH-001 gets a verified fix; GH-005 stays manual_review (no fabricated SHA)', () => {
  const scanned = scanFile('.github/workflows/ci.yml', INSECURE_WORKFLOW);
  const result = runPatchAndVerifyLoop([scanned.file], scanned.findings);
  const byRule = new Map(result.updatedFindings.map((f) => [f.ruleId, f.status]));
  assert.equal(byRule.get('GH-001'), 'fixed_verified');
  assert.equal(byRule.get('GH-005'), 'manual_review');
  const patched = result.patchedFiles[0].patchedContent ?? '';
  assert.match(patched, /permissions:/);
  const rescan = scanFile('.github/workflows/ci.yml', patched);
  assert.equal(rescan.file.syntaxValid, true);
});

test('patch loop: DF-002 unpinned image is manual_review (no fabricated digest)', () => {
  const scanned = scanFile('Dockerfile', INSECURE_DOCKERFILE);
  const result = runPatchAndVerifyLoop([scanned.file], scanned.findings);
  const df002 = result.updatedFindings.find((f) => f.ruleId === 'DF-002');
  assert.equal(df002?.status, 'manual_review');
});
