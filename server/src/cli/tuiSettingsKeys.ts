import type readline from 'node:readline';
import type { CliSettings } from './settings.js';
import { SETTINGS_FIELDS } from './tuiMenus.js';
export interface SettingsKeyCtx {
  settings: CliSettings;
  setSettings: (s: CliSettings) => void;
  sel: number;
  setSel: (n: number) => void;
  editing: boolean;
  setEditing: (v: boolean) => void;
  editBuffer: string;
  setEditBuffer: (v: string) => void;
  close: () => void;
  cycleEffort: (dir: 1 | -1) => void;
}
/** Keyboard handling for the TUI settings overlay (Ctrl+,). Always consumes the key. */
export function handleSettingsKey(ctx: SettingsKeyCtx, key: readline.Key): void {
  if (key.name === 'escape') {
    ctx.close();
    ctx.setEditing(false);
    return;
  }
  if (ctx.editing) {
    if (key.name === 'return' || key.name === 'enter') {
      const field = SETTINGS_FIELDS[ctx.sel];
      if (!field.cycle) {
        ctx.setSettings({ ...ctx.settings, [field.key]: ctx.editBuffer });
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
  if (key.name === 'up' || key.name === 'k') {
    ctx.setSel((ctx.sel - 1 + SETTINGS_FIELDS.length) % SETTINGS_FIELDS.length);
    return;
  }
  if (key.name === 'down' || key.name === 'j') {
    ctx.setSel((ctx.sel + 1) % SETTINGS_FIELDS.length);
    return;
  }
  if (key.name === 'return' || key.name === 'enter') {
    const field = SETTINGS_FIELDS[ctx.sel];
    if (field.cycle) {
      ctx.cycleEffort(1);
    } else {
      ctx.setEditing(true);
      ctx.setEditBuffer(field.key === 'apiKey' ? '' : String(ctx.settings[field.key]));
    }
  }
}
