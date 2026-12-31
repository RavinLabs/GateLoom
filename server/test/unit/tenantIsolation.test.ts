import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fakeRun } from '../fixtures/runs.js';

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-tenant-'));
process.chdir(tmpRoot);
const { resolveTenantId, RunStore } = await import('../../src/core/store.js');

test('resolveTenantId validates safe identifiers and defaults invalid input', () => {
  assert.equal(resolveTenantId('org-alpha_1.prod'), 'org-alpha_1.prod');
  assert.equal(resolveTenantId(''), 'default');
  assert.equal(resolveTenantId('../escape'), 'default');
  assert.equal(resolveTenantId(undefined), 'default');
});

test('SQLite RunStore enforces strict multi-tenant isolation across save/list/get/remove/clear', () => {
  const store = new RunStore();
  assert.equal(store.backend(), 'sqlite');

  store.save(fakeRun({ id: 't-a-1' }), 'tenant-a');
  store.save(fakeRun({ id: 't-b-1' }), 'tenant-b');

  assert.deepEqual(store.list('tenant-a').map((r) => r.id), ['t-a-1']);
  assert.deepEqual(store.list('tenant-b').map((r) => r.id), ['t-b-1']);

  assert.equal(store.get('t-b-1', 'tenant-a'), undefined);
  assert.equal(store.remove('t-b-1', 'tenant-a'), false);
  assert.equal(store.clear('tenant-a'), 1);

  assert.equal(store.list('tenant-a').length, 0);
  assert.equal(store.get('t-b-1', 'tenant-b')?.id, 't-b-1');
  store.clear('tenant-b');
});
