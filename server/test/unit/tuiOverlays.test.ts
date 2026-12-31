import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  deleteTuiSession,
  listTuiSessions,
  loadTuiSessionById,
  newTuiSession,
  saveTuiSession,
} from '../../src/cli/commands/sessionStore.js';
import { loadCliSettings } from '../../src/cli/commands/settings.js';
import {
  buildSessionsOverlay,
  buildSettingsOverlay,
  filterSettingsFields,
  matchSlashCommands,
} from '../../src/cli/tui/tuiMenus.js';
import { handleSettingsKey } from '../../src/cli/tui/tuiSettingsKeys.js';

test('sessionStore saves, lists newest-first, reloads by id, rejects traversal, and deletes', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-sess-'));
  try {
    const s1 = newTuiSession(1000);
    s1.messages = [{ role: 'user', text: 'first session query', ts: 1000 }];
    saveTuiSession(s1, home);
    await new Promise((r) => setTimeout(r, 10));

    const s2 = newTuiSession(2000);
    s2.messages = [{ role: 'user', text: 'second session query', ts: 2000 }];
    saveTuiSession(s2, home);

    const list = listTuiSessions(home);
    assert.equal(list.length, 2);
    assert.equal(list[0].id, s2.id);
    assert.equal(list[0].title, 'second session query');
    assert.equal(list[1].id, s1.id);

    const loaded = loadTuiSessionById(s1.id, home);
    assert.equal(loaded?.title, 'first session query');
    assert.equal(loadTuiSessionById('../escape', home), null);

    assert.equal(deleteTuiSession(s1.id, home), true);
    assert.equal(listTuiSessions(home).length, 1);
    assert.equal(loadTuiSessionById(s1.id, home), null);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('matchSlashCommands ranks prefix matches first and falls back to substring matches', () => {
  const se = matchSlashCommands('se').map((c) => c.label);
  assert.ok(se.includes('/sessions'));
  assert.ok(se.includes('/settings'));
  assert.ok(se.indexOf('/sessions') < se.indexOf('/close'));

  const mod = matchSlashCommands('mod').map((c) => c.label);
  assert.equal(mod[0], '/models');
});

test('searchable settings overlay filters rows and cycles toggles with arrows', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-set-'));
  try {
    let settings = loadCliSettings(home);
    let search = '';
    let sel = 0;
    let editing = false;
    let editBuffer = '';
    let closed = false;

    const ctx = () => ({
      settings,
      setSettings: (s: typeof settings) => {
        settings = s;
      },
      sel,
      setSel: (n: number) => {
        sel = n;
      },
      editing,
      setEditing: (v: boolean) => {
        editing = v;
      },
      editBuffer,
      setEditBuffer: (v: string) => {
        editBuffer = v;
      },
      search,
      setSearch: (v: string) => {
        search = v;
      },
      close: () => {
        closed = true;
      },
      cycleEffort: (dir: 1 | -1) => {
        settings = { ...settings, effort: dir === 1 ? 'high' : 'low' };
      },
    });

    // Type "time" to filter to Timestamps toggle
    for (const ch of 'time') {
      handleSettingsKey(ctx(), { name: ch, sequence: ch, ctrl: false, meta: false });
    }
    const filtered = filterSettingsFields(search);
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].field.key, 'showTimestamps');

    // Right arrow toggles showTimestamps on
    handleSettingsKey(ctx(), { name: 'right', sequence: '\x1b[C', ctrl: false, meta: false });
    assert.equal(settings.showTimestamps, true);

    const ov = buildSettingsOverlay({ open: true, settings, selected: sel, editing, editBuffer, search });
    assert.equal(ov?.rows.length, 1);
    assert.equal(ov?.rows[0].value, 'on');

    // First Esc clears search, second Esc closes overlay
    handleSettingsKey(ctx(), { name: 'escape', sequence: '\x1b', ctrl: false, meta: false });
    assert.equal(search, '');
    assert.equal(closed, false);
    handleSettingsKey(ctx(), { name: 'escape', sequence: '\x1b', ctrl: false, meta: false });
    assert.equal(closed, true);

    // Sessions overlay renders filtered rows
    const sov = buildSessionsOverlay({
      open: true,
      currentSessionId: 'a',
      selected: 0,
      search: 'alp',
      sessions: [
        { id: 'a', title: 'Alpha scan', createdAt: 1, updatedAt: Date.now(), messageCount: 2 },
        { id: 'b', title: 'Beta check', createdAt: 1, updatedAt: Date.now(), messageCount: 1 },
      ],
    });
    assert.equal(sov?.items.length, 1);
    assert.equal(sov?.items[0].active, true);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});
