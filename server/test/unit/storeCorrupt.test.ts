import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

// Isolated process: corrupt the store file BEFORE importing the store module.
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-store-corrupt-'));
fs.mkdirSync(path.join(tmpRoot, 'data'), { recursive: true });
fs.writeFileSync(path.join(tmpRoot, 'data', 'runs.json'), '{not json!!', 'utf8');
process.chdir(tmpRoot);
const { RunStore } = await import('../../src/core/store.js');

test('RunStore ignores legacy runs.json (starts empty, never auto-imports stale scans)', () => {
  const store = new RunStore();
  assert.deepEqual(store.list(), []);
  store.save({ id: 'after-corrupt' } as never);
  assert.equal(store.list().length, 1);
  store.clear();
});
