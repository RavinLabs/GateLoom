import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { resolveProviderConfig } from '../../src/config.js';
import { executeComposerMessage } from '../../src/composer/service.js';
import { RunStore } from '../../src/core/store.js';
import { CROSS_FILE_LEAK_FILES } from '../fixtures/configs.js';

test('composer service: scan_local cross-file fixture, then explain/history/show intents', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-composer-'));
  const store = new RunStore();
  const createdIds: string[] = [];
  try {
    for (const f of CROSS_FILE_LEAK_FILES) {
      const full = path.join(dir, f.path);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, f.content, 'utf8');
    }
    const deps = { store, providerConfig: resolveProviderConfig({}), sessionId: 'sess-composer-test' };

    const scan = await executeComposerMessage(`scan ${dir}`, deps, { localPathsAllowed: true });
    assert.equal(scan.intent.kind, 'scan_local');
    assert.ok(scan.scan, 'scan_local should produce a run');
    createdIds.push(scan.scan.id);
    assert.equal(scan.scan.sessionId, 'sess-composer-test');
    assert.ok(scan.scan.chains.some((c) => c.chainId === 'CF-001'), 'expected CF-001 chain');
    assert.match(scan.reply, /CF-001/);

    const explained = await executeComposerMessage('explain CF-001', deps, { localPathsAllowed: true });
    assert.equal(explained.intent.kind, 'explain');
    assert.match(explained.reply, /CF-001/);
    assert.match(explained.reply, /secret/i);

    const history = await executeComposerMessage('history', deps, { localPathsAllowed: true });
    assert.match(history.reply, new RegExp(scan.scan.id));

    const shown = await executeComposerMessage(`show ${scan.scan.id}`, deps, { localPathsAllowed: true });
    assert.equal(shown.scan?.id, scan.scan.id);

    const exported = await executeComposerMessage('export diff', deps, { localPathsAllowed: true });
    assert.equal(exported.downloadUrl, `/api/scans/${scan.scan.id}/diff`);
  } finally {
    for (const id of createdIds) store.remove(id);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('composer service: scan_local without opt-in explains how to enable it', async () => {
  const store = new RunStore();
  const res = await executeComposerMessage('scan /some/local/repo', {
    store,
    providerConfig: resolveProviderConfig({}),
  });
  assert.equal(res.intent.kind, 'scan_local');
  assert.match(res.reply, /GATELOOM_ALLOW_LOCAL_PATHS=1/);
});
