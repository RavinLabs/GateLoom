import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseIntentDeterministic } from '../../src/composer/parse.js';
import { parseGhAuthStatus } from '../../src/github/ghCli.js';

test('parser: scan a GitHub URL', () => {
  const intent = parseIntentDeterministic('scan https://github.com/owner/repo please');
  assert.equal(intent.kind, 'scan_repo');
  assert.equal(intent.repoUrl, 'https://github.com/owner/repo');
});

test('parser: scan a local workspace (posix and windows paths)', () => {
  const posix = parseIntentDeterministic('check my project at /home/you/project');
  assert.equal(posix.kind, 'scan_local');
  assert.equal(posix.localPath, '/home/you/project');

  const win = parseIntentDeterministic('scan C:\\Users\\you\\project');
  assert.equal(win.kind, 'scan_local');
  assert.equal(win.localPath, 'C:\\Users\\you\\project');
});

test('parser: explain, history, doctor, export intents', () => {
  assert.deepEqual(
    (() => { const i = parseIntentDeterministic('explain CF-001'); return [i.kind, i.query]; })(),
    ['explain', 'CF-001']
  );
  assert.equal(parseIntentDeterministic('show history').kind, 'history');
  assert.equal(parseIntentDeterminismDoctor(), 'doctor');
  const exp = parseIntentDeterministic('export diff');
  assert.equal(exp.kind, 'export');
  assert.equal(exp.exportKind, 'diff');
});

function parseIntentDeterminismDoctor(): string {
  return parseIntentDeterministic('doctor').kind;
}

test('parser: connect github intent', () => {
  assert.equal(parseIntentDeterministic('connect github').kind, 'github_connect');
  assert.equal(parseIntentDeterministic('please log in to github').kind, 'github_connect');
});

test('parser: unknown text stays unknown (no hallucinated action)', () => {
  assert.equal(parseIntentDeterministic('tell me a joke').kind, 'unknown');
});

test('parser: owner/repo slugs are never misparsed as local POSIX paths', () => {
  const faim = parseIntentDeterministic('Check RavinLabs/FAIM for any obvious security mistakes');
  assert.notEqual(faim.kind, 'scan_local');
  assert.equal(faim.localPath, undefined);

  const ca = parseIntentDeterministic('Audit RavinLabs/Corridor-Audit dependencies and CI workflows');
  assert.notEqual(ca.kind, 'scan_local');
  assert.equal(ca.localPath, undefined);
});

test('parseGhAuthStatus parses authenticated and unauthenticated output', () => {
  const ok = parseGhAuthStatus('✓ Logged in to github.com account someuser (keyring)\n', 0);
  assert.equal(ok.authenticated, true);
  assert.equal(ok.login, 'someuser');
  assert.equal(ok.host, 'github.com');

  const bad = parseGhAuthStatus('You are not logged in to any GitHub hosts.\n', 1);
  assert.equal(bad.authenticated, false);
});
