import type readline from 'node:readline';
import type { CliSettings } from '../commands/settings.js';
import { filterSettingsFields } from './tuiMenus.js';

export interface SettingsKeyCtx {
  settings: CliSettings;
  setSettings: (s: CliSettings) => void;
  sel: number;
  setSel: (n: number) => void;
  editing: boolean;
  setEditing: (v: boolean) => void;
  editBuffer: string;
  setEditBuffer: (v: string) => void;
  search?: string;
  setSearch?: (v: string) => void;
  close: () => void;
  cycleEffort: (dir: 1 | -1) => void;
}

/** Keyboard handling for the searchable grouped TUI settings overlay (Ctrl+,). */
export function handleSettingsKey(ctx: SettingsKeyCtx, key: readline.Key): void {
  const search = ctx.search ?? '';
  const setSearch = ctx.setSearch ?? (() => {});
  const filtered = filterSettingsFields(search);
  const clampedSel = filtered.length === 0 ? 0 : Math.max(0, Math.min(ctx.sel, filtered.length - 1));
  const current = filtered[clampedSel]?.field;

  if (key.name === 'escape') {
    if (ctx.editing) {
      ctx.setEditing(false);
      return;
    }
    if (search.length > 0 && ctx.setSearch) {
      setSearch('');
      ctx.setSel(0);
      return;
    }
    ctx.close();
    ctx.setEditing(false);
    return;
  }

  if (ctx.editing) {
    if (key.name === 'return' || key.name === 'enter') {
      if (current && !current.cycle) {
        ctx.setSettings({ ...ctx.settings, [current.key]: ctx.editBuffer });
      }
      ctx.setEditing(false);
      return;
    }
    if (key.name === 'backspace') {
      ctx.setEditBuffer(ctx.editBuffer.slice(0, -1));
      return;
    }
    if (key.sequence && key.sequence.length === 1 && !key.ctrl && !key.meta) {
      ctx.setEditBuffer(ctx.editBuffer + key.sequence);
    }
    return;
  }

  if (key.name === 'up' && filtered.length > 0) {
    ctx.setSel((clampedSel - 1 + filtered.length) % filtered.length);
    return;
  }
  if (key.name === 'down' && filtered.length > 0) {
    ctx.setSel((clampedSel + 1) % filtered.length);
    return;
  }

  // Left/right arrows cycle enum & toggle values directly (matches `< value >` UI)
  if ((key.name === 'left' || key.name === 'right') && current?.cycle) {
    if (current.kind === 'effort') {
      ctx.cycleEffort(key.name === 'right' ? 1 : -1);
    } else if (current.kind === 'toggle') {
      const k = current.key as 'showContext' | 'showTimestamps' | 'showTabBar' | 'showHomeHints';
      ctx.setSettings({ ...ctx.settings, [k]: !ctx.settings[k] });
    }
    return;
  }

  if ((key.name === 'return' || key.name === 'enter') && current) {
    if (current.kind === 'effort') {
      ctx.cycleEffort(1);
    } else if (current.kind === 'toggle') {
      const k = current.key as 'showContext' | 'showTimestamps' | 'showTabBar' | 'showHomeHints';
      ctx.setSettings({ ...ctx.settings, [k]: !ctx.settings[k] });
    } else {
      ctx.setEditing(true);
      ctx.setEditBuffer(current.key === 'apiKey' ? '' : String(ctx.settings[current.key]));
    }
    return;
  }

  // Live search typing in Settings overlay (just like modern TUI settings)
  if (ctx.setSearch) {
    if (key.name === 'backspace') {
      if (search.length > 0) {
        setSearch(search.slice(0, -1));
        ctx.setSel(0);
      }
      return;
    }
    if (key.sequence && key.sequence.length === 1 && !key.ctrl && !key.meta) {
      setSearch(search + key.sequence);
      ctx.setSel(0);
    }
  }
}
