import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';

test('ComposerSessionsDb: CRUD, enc:v2 at-rest encryption, and strict multi-tenant isolation', async () => {
  const prevDir = process.env.GATELOOM_DATA_DIR;
  const prevKey = process.env.GATELOOM_DATA_KEY;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-cs-test-'));
  process.env.GATELOOM_DATA_DIR = tmpDir;
  process.env.GATELOOM_DATA_KEY = 'composer-session-test-secret-key';

  try {
    const { ComposerSessionsDb } = await import('../../src/core/composerSessionsDb.js');
    const db = new ComposerSessionsDb();

    const saved = db.upsert('tenant-a', {
      id: 's-alpha-1',
      title: 'Audit Dockerfile',
      createdAt: 1000,
      updatedAt: 2000,
      messageCount: 1,
      messages: [{ role: 'user', text: 'super-secret-prompt-token' }],
    });
    assert.ok(saved);
    assert.equal(saved.messageCount, 1);

    // Raw SQLite row must be encrypted with enc:v2:
    const raw = new DatabaseSync(path.join(tmpDir, 'gateloom.db'));
    const row = raw.prepare('SELECT payload FROM composer_sessions WHERE id = ?').get('s-alpha-1') as { payload: string };
    assert.ok(row.payload.startsWith('enc:v2:'));
    assert.equal(row.payload.includes('super-secret-prompt-token'), false);
    raw.close();

    // Tenant A can list, read, and rename
    assert.equal(db.list('tenant-a').length, 1);
    const loadedA = db.get('tenant-a', 's-alpha-1');
    assert.equal(loadedA?.title, 'Audit Dockerfile');
    assert.equal(loadedA?.messages.length, 1);

    // Tenant B is completely isolated
    assert.equal(db.list('tenant-b').length, 0);
    assert.equal(db.get('tenant-b', 's-alpha-1'), null);
    assert.equal(db.rename('tenant-b', 's-alpha-1', 'Hijacked'), false);
    assert.equal(db.remove('tenant-b', 's-alpha-1'), false);
    assert.equal(
      db.upsert('tenant-b', {
        id: 's-alpha-1',
        title: 'Overwrite attempt',
        createdAt: 1,
        updatedAt: 2,
        messageCount: 0,
        messages: [],
      }),
      null,
    );

    assert.equal(db.rename('tenant-a', 's-alpha-1', 'Renamed Session'), true);
    assert.equal(db.get('tenant-a', 's-alpha-1')?.title, 'Renamed Session');
    assert.equal(db.remove('tenant-a', 's-alpha-1'), true);
    assert.equal(db.list('tenant-a').length, 0);
  } finally {
    if (prevDir === undefined) delete process.env.GATELOOM_DATA_DIR;
    else process.env.GATELOOM_DATA_DIR = prevDir;
    if (prevKey === undefined) delete process.env.GATELOOM_DATA_KEY;
    else process.env.GATELOOM_DATA_KEY = prevKey;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
