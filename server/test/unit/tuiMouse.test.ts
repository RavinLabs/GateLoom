import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hitTestPromptMeta, hitTestStatusBar, hitTestTabBar, parseSgrMouseEvents } from '../../src/cli/tui/tuiMouse.js';

test('parseSgrMouseEvents parses click press, release, and scroll wheel', () => {
  const evs = parseSgrMouseEvents('\x1b[<0;28;1M\x1b[<0;28;1m\x1b[<64;10;10M');
  assert.equal(evs.length, 3);
  assert.deepEqual(evs[0], { btn: 0, col: 28, row: 1, press: true });
  assert.deepEqual(evs[1], { btn: 0, col: 28, row: 1, press: false });
  assert.deepEqual(evs[2], { btn: 64, col: 10, row: 10, press: true });
});

test('hitTestTabBar detects tab clicks, close "×", and "+" button accurately', () => {
  // " ◆ GateLoom TUI │ 1: hui × │ + "
  assert.deepEqual(hitTestTabBar({ col: 20, tabTitles: ['hui'] }), { kind: 'tab', index: 0 });
  assert.deepEqual(hitTestTabBar({ col: 27, tabTitles: ['hui'] }), { kind: 'tab_close', index: 0 });
  assert.deepEqual(hitTestTabBar({ col: 30, tabTitles: ['hui'] }), { kind: 'new_tab' });
  assert.equal(hitTestTabBar({ col: 5, tabTitles: ['hui'] }), null);
});

test('hitTestStatusBar detects settings, context, and quit actions', () => {
  const width = 100;
  const right = 'ctrl+, settings  ctrl+o context  ctrl+c quit  v0.1.0 ';
  const start = width - right.length + 1;
  assert.equal(hitTestStatusBar(start + 2, width), 'settings');
  assert.equal(hitTestStatusBar(start + right.indexOf('ctrl+o context') + 1, width), 'context');
  assert.equal(hitTestStatusBar(start + right.indexOf('ctrl+c quit') + 1, width), 'quit');
  assert.equal(hitTestStatusBar(5, width), null);
});

test('hitTestPromptMeta detects effort and models clicks', () => {
  const cardW = 78;
  const cardStart = 10;
  const innerW = cardW - 4;
  const modelsStart = cardStart + 1 + innerW - 'ctrl+p models'.length - 1;
  const effortStart = modelsStart - 2 - 'tab effort'.length;
  assert.equal(hitTestPromptMeta(modelsStart + 2, cardStart, cardW), 'models');
  assert.equal(hitTestPromptMeta(effortStart + 2, cardStart, cardW), 'effort');
  assert.equal(hitTestPromptMeta(cardStart + 2, cardStart, cardW), null);
});
