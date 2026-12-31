import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { applyPatchesToWorkspace, undoAppliedPatches, formatApplyResults } from '../../src/cli/commands/apply.js';
import { collectConfigFiles } from '../../src/cli/commands/collect.js';
import { fakeRun } from '../fixtures/runs.js';

test('apply: traversal path, missing file, and no-patch files are skipped with reasons', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-apply-edge-'));
  try {
    fs.writeFileSync(path.join(dir, 'Dockerfile'), 'FROM node\nUSER root\n', 'utf8');
    const run = fakeRun({
      id: 'apply-edge',
      files: [
        { path: '../evil.txt', kind: 'dockerfile', content: 'x', patchedContent: 'y', syntaxValid: true },
        { path: 'missing.yml', kind: 'workflow', content: 'a', patchedContent: 'b', syntaxValid: true },
        { path: 'Dockerfile', kind: 'dockerfile', content: 'FROM node\nUSER root\n', syntaxValid: true },
      ] as never,
    });
    const results = applyPatchesToWorkspace(run, dir);
    const byPath = new Map(results.map((r) => [r.path, r.status]));
    assert.equal(byPath.get('../evil.txt'), 'skipped_changed');
    assert.equal(byPath.get('missing.yml'), 'skipped_missing');
    assert.equal(byPath.get('Dockerfile'), 'skipped_no_patch');
    assert.match(formatApplyResults(results), /skipped_no_patch/);
    const undone = undoAppliedPatches(run, dir);
    assert.ok(undone.every((r) => r.status === 'no_backup'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('collect: single file target, oversize file rejection, missing path', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-collect-'));
  try {
    const single = path.join(dir, 'Dockerfile');
    fs.writeFileSync(single, 'FROM node\n', 'utf8');
    const one = await collectConfigFiles(single);
    assert.equal(one.length, 1);
    assert.equal(one[0].path, 'Dockerfile');

    const big = path.join(dir, 'big.yml');
    fs.writeFileSync(big, 'x'.repeat(90_000), 'utf8');
    await assert.rejects(collectConfigFiles(big), /exceeds/);

    await assert.rejects(collectConfigFiles('/no/such/path/here'), /not found/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
