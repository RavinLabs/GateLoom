import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { parseArgs, CliUsageError, defaultServerUrl } from '../../src/cli/commands/args.js';
import { collectConfigFiles } from '../../src/cli/commands/collect.js';

test('parseArgs: scan command with target, server and json flags', () => {
  const args = parseArgs(['scan', 'demo:cross-file-secret-leak', '--json', '--server', 'http://localhost:9000']);
  assert.equal(args.command, 'scan');
  assert.deepEqual(args.positional, ['demo:cross-file-secret-leak']);
  assert.equal(args.json, true);
  assert.equal(args.server, 'http://localhost:9000');
});

test('parseArgs: unknown command and missing flag values are usage errors', () => {
  assert.throws(() => parseArgs(['bogus']), CliUsageError);
  assert.throws(() => parseArgs(['scan', '--server']), CliUsageError);
  assert.throws(() => parseArgs(['history', '--limit', 'zero']), CliUsageError);
});

test('defaultServerUrl prefers --server, then GATELOOM_URL, then localhost:8787', () => {
  const prev = process.env.GATELOOM_URL;
  try {
    delete process.env.GATELOOM_URL;
    assert.equal(defaultServerUrl(parseArgs(['history'])), 'http://localhost:8787');
    process.env.GATELOOM_URL = 'http://example.test:1234';
    assert.equal(defaultServerUrl(parseArgs(['history'])), 'http://example.test:1234');
    assert.equal(
      defaultServerUrl(parseArgs(['history', '--server', 'http://localhost:9999'])),
      'http://localhost:9999'
    );
  } finally {
    if (prev === undefined) delete process.env.GATELOOM_URL;
    else process.env.GATELOOM_URL = prev;
  }
});

test('collectConfigFiles finds Dockerfile, compose and workflows with POSIX relative paths', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-cli-'));
  try {
    fs.mkdirSync(path.join(root, '.github', 'workflows'), { recursive: true });
    fs.writeFileSync(path.join(root, 'Dockerfile'), 'FROM node:22\nUSER node\n');
    fs.writeFileSync(path.join(root, 'docker-compose.yml'), 'services:\n  app:\n    build: .\n');
    fs.writeFileSync(path.join(root, '.github', 'workflows', 'ci.yml'), 'name: ci\n');
    fs.writeFileSync(path.join(root, 'README.md'), 'ignore me\n');
    fs.mkdirSync(path.join(root, 'node_modules'), { recursive: true });
    fs.writeFileSync(path.join(root, 'node_modules', 'Dockerfile'), 'FROM ignored\n');

    const files = await collectConfigFiles(root);
    const paths = files.map((f) => f.path).sort();
    assert.deepEqual(paths, ['.github/workflows/ci.yml', 'Dockerfile', 'docker-compose.yml']);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('apply/undo round-trip: hash-guarded patch write and restore', async () => {
  const { applyPatchesToWorkspace, undoAppliedPatches } = await import('../../src/cli/commands/apply.js');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-apply-'));
  try {
    const original = 'FROM node\nUSER root\n';
    const patched = 'FROM node\nUSER appuser\n';
    fs.writeFileSync(path.join(root, 'Dockerfile'), original);
    const run = {
      id: 'testapply1',
      files: [
        { path: 'Dockerfile', kind: 'dockerfile', content: original, patchedContent: patched, syntaxValid: true },
      ],
    } as never;
    const applied = applyPatchesToWorkspace(run, root);
    assert.equal(applied[0].status, 'applied');
    assert.equal(fs.readFileSync(path.join(root, 'Dockerfile'), 'utf8'), patched);

    const undone = undoAppliedPatches(run, root);
    assert.equal(undone[0].status, 'restored');
    assert.equal(fs.readFileSync(path.join(root, 'Dockerfile'), 'utf8'), original);

    // Changed-since-scan guard: edited file must be refused.
    fs.writeFileSync(path.join(root, 'Dockerfile'), 'FROM node\nUSER someone-else\n');
    const refused = applyPatchesToWorkspace(run, root);
    assert.equal(refused[0].status, 'skipped_changed');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
