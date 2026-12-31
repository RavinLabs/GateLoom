import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseComposerIntent, parseIntentDeterministic } from '../../src/composer/parse.js';
import { executeComposerMessage } from '../../src/composer/service.js';
import { resolveProviderConfig } from '../../src/config.js';
import type { RunStore } from '../../src/core/store.js';

function fakeStore(): RunStore {
  return {
    list: () => [],
    get: () => undefined,
    save: () => {},
    remove: () => false,
    clear: () => 0,
  } as unknown as RunStore;
}

const deps = () => ({ store: fakeStore(), providerConfig: resolveProviderConfig({}) });

test('parser branches: export audit, show last, status findings, windows path, quoted path', () => {
  assert.deepEqual(
    (() => { const i = parseIntentDeterministic('export audit'); return [i.kind, i.exportKind]; })(),
    ['export', 'audit']
  );
  assert.equal(parseIntentDeterministic('show last scan').kind, 'show_scan');
  assert.equal(parseIntentDeterministic('what did you find?').kind, 'status');
  const win = parseIntentDeterministic('scan C:\\Users\\dev\\repo');
  assert.equal(win.kind, 'scan_local');
  assert.equal(win.localPath, 'C:\\Users\\dev\\repo');
  const quoted = parseIntentDeterministic('scan `/tmp/my repo`');
  assert.equal(quoted.kind, 'scan_local');
});

test('parser: scan verb without any target still yields a scan intent for the UI to complete', () => {
  const intent = parseIntentDeterministic('scan');
  assert.ok(intent.kind === 'scan_local' || intent.kind === 'scan_repo');
  assert.equal(intent.repoUrl, undefined);
});

test('LLM intent classification falls back to deterministic on garbage model output', async () => {
  const garbage = { name: 'fake', model: 'fake', async complete() { return 'not json at all'; } };
  const intent = await parseComposerIntent('tell me a joke', garbage);
  assert.equal(intent.kind, 'unknown');
  assert.equal(intent.via, 'rules');
});

test('LLM intent classification accepts valid JSON but deterministic entities win', async () => {
  const fake = {
    name: 'fake',
    model: 'fake',
    async complete() {
      return JSON.stringify({ kind: 'scan_repo', repoUrl: 'https://github.com/wrong/model', localPath: null, scanId: null, query: null, exportKind: null });
    },
  };
  const intent = await parseComposerIntent('scan https://github.com/real/repo', fake);
  assert.equal(intent.kind, 'scan_repo');
  assert.equal(intent.repoUrl, 'https://github.com/real/repo');
});

test('service: empty-store intents (show/status/explain/export) reply helpfully without crashing', async () => {
  const show = await executeComposerMessage('show last scan', deps());
  assert.match(show.reply, /No such scan|history/i);
  const status = await executeComposerMessage('what did you find?', deps());
  assert.match(status.reply, /No scans yet/);
  const explain = await executeComposerMessage('explain CF-001', deps());
  assert.match(explain.reply, /Run a scan first/);
  const exp = await executeComposerMessage('export diff', deps());
  assert.match(exp.reply, /No scan available/);
  const unknown = await executeComposerMessage('tell me a joke', deps());
  assert.match(unknown.reply, /No LLM provider|Settings/i);
});

test('service: scan intents without a target ask for one (repo and local)', async () => {
  const repo = await executeComposerMessage('scan', deps());
  assert.match(repo.reply, /Which|Give me|path|repo/i);
  const local = await executeComposerMessage('scan /some/path', deps());
  assert.match(local.reply, /GATELOOM_ALLOW_LOCAL_PATHS=1/);
});

test('service: github_connect reports gh status shape without assuming auth', async () => {
  // Never spawn an interactive `gh auth login --web` process during unit tests.
  const prevPath = process.env.PATH;
  process.env.PATH = '';
  try {
    const res = await executeComposerMessage('connect github', deps());
    assert.equal(res.intent.kind, 'github_connect');
    assert.ok(res.reply.length > 0);
  } finally {
    if (prevPath === undefined) delete process.env.PATH;
    else process.env.PATH = prevPath;
  }
});
