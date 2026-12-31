import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fakeRun } from '../fixtures/runs.js';

// Isolate the JSON store into a temp cwd BEFORE importing the module (it resolves data/ from cwd at load).
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-store-'));
process.chdir(tmpRoot);
const { RunStore } = await import('../../src/core/store.js');

test('RunStore save/list/get/remove/clear round-trip', async () => {
  const store = new RunStore();
  const run = fakeRun({ id: 'store-test-1', sessionId: 'sess-store' });
  store.save(run);

  const listed = store.list();
  assert.equal(listed.length, 1);
  assert.equal(listed[0].id, 'store-test-1');
  assert.equal(listed[0].sessionId, 'sess-store');
  assert.equal(store.get('store-test-1')?.sessionId, 'sess-store');

  // persisted to SQLite database under the temp cwd
  assert.equal(store.backend(), 'sqlite');
  assert.ok(fs.existsSync(path.join(tmpRoot, 'data', 'gateloom.db')));
  assert.ok(store.storageBytes() > 0);

  assert.equal(store.remove('store-test-1'), true);
  assert.equal(store.remove('store-test-1'), false);
  assert.equal(store.list().length, 0);

  store.save(fakeRun({ id: 'a' }));
  store.save(fakeRun({ id: 'b' }));
  assert.equal(store.clear(), 2);
  assert.equal(store.list().length, 0);
});

test('RunStore reloads persisted runs from disk', async () => {
  const first = new RunStore();
  first.save(fakeRun({ id: 'persist-1' }));
  const second = new RunStore();
  assert.equal(second.get('persist-1')?.id, 'persist-1');
  second.clear();
});
