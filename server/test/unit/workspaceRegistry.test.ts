import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { isFullyQualifiedPath, WorkspaceRegistry } from '../../src/core/workspaceRegistry.js';

test('isFullyQualifiedPath rejects relative and Windows drive-relative paths', () => {
  assert.equal(isFullyQualifiedPath('/home/user/repo', 'linux'), true);
  assert.equal(isFullyQualifiedPath('relative/repo', 'linux'), false);
  assert.equal(isFullyQualifiedPath('./repo', 'linux'), false);
  assert.equal(isFullyQualifiedPath('C:\\Users\\dev\\repo', 'win32'), true);
  assert.equal(isFullyQualifiedPath('C:work', 'win32'), false);
  assert.equal(isFullyQualifiedPath('\\repo', 'win32'), false);
});

test('WorkspaceRegistry canonicalizes, deduplicates, checks availability, and removes without deleting disk files', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-ws-test-'));
  const regFile = path.join(tmpRoot, 'workspaces.json');
  const projectDir = path.join(tmpRoot, 'my-app');
  fs.mkdirSync(projectDir);

  try {
    const reg = new WorkspaceRegistry(regFile);
    assert.throws(() => reg.add('relative/path'), /fully qualified/i);

    const added = reg.add(projectDir);
    assert.equal(added.title, 'my-app');
    assert.equal(added.available, true);

    // Adding the same folder again deduplicates and returns the existing id
    const again = reg.add(projectDir + path.sep);
    assert.equal(again.id, added.id);
    assert.equal(reg.list().length, 1);

    // Removing removes only the registry entry — disk directory stays untouched
    assert.equal(reg.remove(added.id), true);
    assert.equal(reg.list().length, 0);
    assert.equal(fs.existsSync(projectDir), true);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
