import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { parseArgs } from '../../src/cli/commands/args.js';
import { loadCliSettings, providerConfigFromCliSettings, saveCliSettings, slotModel } from '../../src/cli/commands/settings.js';
import { loadTuiSession, saveTuiSession, newTuiSession } from '../../src/cli/commands/sessionStore.js';
import { renderTui } from '../../src/cli/tui/tuiRender.js';

test('parseArgs: bare --tui and tui command', () => {
  assert.equal(parseArgs(['--tui']).command, 'tui');
  assert.equal(parseArgs(['tui']).command, 'tui');
});

test('cli settings round-trip in a temp home; env defaults when file missing', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-settings-'));
  try {
    const loaded = loadCliSettings(home);
    assert.equal(loaded.model, '');
    saveCliSettings({ ...loaded, model: 'gpt-5', effort: 'high', apiKey: 'sk-test' }, home);
    const again = loadCliSettings(home);
    assert.equal(again.model, 'gpt-5');
    assert.equal(again.effort, 'high');
    assert.equal(again.apiKey, 'sk-test');
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('providerConfigFromCliSettings: slot routing + reasoning gate by model family', () => {
  const base = loadCliSettings(path.join(os.tmpdir(), 'gateloom-no-such-home-xyz'));
  const reasoning = providerConfigFromCliSettings({ ...base, model: 'gpt-5', strongModel: 'gpt-5', effort: 'high', apiKey: 'k' });
  assert.equal(reasoning.mode, 'live_llm');
  assert.equal(reasoning.reasoningEffort, 'high');
  assert.equal(slotModel({ ...base, model: 'gpt-5', strongModel: 'gpt-5', effort: 'high' }), 'gpt-5');

  const plain = providerConfigFromCliSettings({ ...base, model: 'gpt-4o-mini', effort: 'high', apiKey: 'k' });
  assert.equal(plain.reasoningEffort, undefined);
});

test('tui session persists and reloads with messages + stable id', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-tui-session-'));
  try {
    const session = newTuiSession(1000);
    session.messages = [{ role: 'user', text: 'scan /tmp/x', ts: 1001 }];
    saveTuiSession(session, home);
    const loaded = loadTuiSession(home);
    assert.equal(loaded.id, session.id);
    assert.equal(loaded.messages.length, 1);
    assert.match(loaded.title, /scan \/tmp\/x/);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('renderTui draws header, transcript, input and help', () => {
  const frame = renderTui({
    title: 'scan my repo',
    sessionId: 'tui-abcdef123456',
    model: 'gpt-5',
    effort: 'high',
    workspace: 'https://github.com/o/r',
    messages: [{ role: 'user', text: 'hello gate' }],
    input: 'doctor',
    cursor: 2,
    busy: false,
    scrollOffset: 0,
    showContext: false,
    contextLines: [],
    menu: null,
    settingsOverlay: null,
    width: 90,
    height: 24,
    color: false,
  });
  assert.match(frame, /GateLoom TUI/);
  assert.match(frame, /hello gate/);
  assert.match(frame, /doctor/);
  assert.match(frame, /gpt-5/);
});
