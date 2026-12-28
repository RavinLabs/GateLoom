import type { RunStore } from '../store.js';
import type { ScanRun } from '../types.js';
import type { CliSettings } from './settings.js';
import { slotModel } from './settings.js';
import type { TuiMenuState, TuiSettingsOverlay } from './tuiRender.js';
export const SLASH_COMMANDS = [
  { cmd: '/scan ', hint: 'scan a repo URL or local path' },
  { cmd: '/findings', hint: 'list findings for the active scan' },
  { cmd: '/chains', hint: 'list cross-file risk chains' },
  { cmd: '/audit', hint: 'SHA-256 audit chain status & head hash' },
  { cmd: '/explain ', hint: 'explain a chain/rule (CF-001, GH-002…)' },
  { cmd: '/export diff', hint: 'export verified unified diff' },
  { cmd: '/export audit', hint: 'export SHA-256 audit JSON' },
  { cmd: '/models', hint: 'discover and pick a live LLM model' },
  { cmd: '/provider', hint: 'pick from 31 LLM providers' },
  { cmd: '/thinking ', hint: 'set effort (minimal|low|medium|high|xhigh|max)' },
  { cmd: '/settings', hint: 'open terminal settings overlay (Ctrl+,)' },
  { cmd: '/history', hint: 'list saved scan runs' },
  { cmd: '/connect github', hint: 'native gh CLI login/status' },
  { cmd: '/doctor', hint: 'runtime, provider and gh status' },
  { cmd: '/new', hint: 'open a new session tab (Ctrl+N)' },
  { cmd: '/close', hint: 'close current session tab (Ctrl+W)' },
  { cmd: '/clear', hint: 'clear visible transcript' },
  { cmd: '/help', hint: 'show GateLoom commands & shortcuts' },
  { cmd: '/exit', hint: 'quit GateLoom TUI' },
];
export const SETTINGS_FIELDS: Array<{ key: keyof CliSettings; label: string; cycle?: boolean }> = [
  { key: 'baseUrl', label: 'Base URL' },
  { key: 'apiKey', label: 'API key' },
  { key: 'model', label: 'Model' },
  { key: 'fastModel', label: 'Fast model' },
  { key: 'strongModel', label: 'Strong model' },
  { key: 'effort', label: 'Effort', cycle: true },
];
export function maskKey(key: string): string {
  if (!key) return '(empty — server env / deterministic)';
  return key.length > 4 ? `••••${key.slice(-4)}` : '••••';
}
export function buildContextLines(args: {
  sessionId: string;
  settings: CliSettings;
  lastRun?: ScanRun;
  store: RunStore;
}): string[] {
  const { sessionId, settings, lastRun, store } = args;
  const lines: string[] = [`session ${sessionId.slice(0, 24)}`, `model ${slotModel(settings)} · ${settings.effort}`];
  lines.push('', 'workspace files:');
  if (lastRun) {
    for (const f of lastRun.files) {
      const n = lastRun.findings.filter((x) => x.filePath === f.path).length;
      lines.push(` ${f.path} (${n})`);
    }
  } else {
    lines.push(' (no scan yet — ask me to scan)');
  }
  lines.push('', 'recent scans:');
  for (const s of store.list().slice(0, 6)) {
    lines.push(` ${s.id} ${s.summary.totalFindings}f/${s.summary.fixedVerified}✓`);
  }
  return lines;
}
export function buildTuiMenu(args: {
  input: string;
  contextFiles: string[];
  modelPickerOpen: boolean;
  modelBusy: boolean;
  modelItems: string[];
  providerPickerOpen?: boolean;
  providerItems?: Array<{ id: string; label: string; baseUrl: string }>;
  currentBaseUrl?: string;
  currentModel: string;
  hi: number;
}): TuiMenuState | null {
  const { input, contextFiles, modelPickerOpen, modelBusy, modelItems, providerPickerOpen, providerItems, currentBaseUrl, currentModel, hi } = args;
  if (providerPickerOpen && providerItems) {
    return {
      title: 'Providers (enter select · esc close)',
      items: providerItems.map((p) => ({
        label: p.label,
        hint: p.baseUrl === currentBaseUrl && currentBaseUrl ? 'current' : p.baseUrl || 'custom URL',
      })),
      hi,
    };
  }
  if (modelPickerOpen) {
    return {
      title: modelBusy ? 'Models — discovering…' : 'Models (enter select · esc close)',
      items: modelItems.map((m) => ({ label: m, hint: m === currentModel ? 'current' : '' })),
      hi,
    };
  }
  if (input.startsWith('/') && !input.includes(' ')) {
    const q = input.slice(1).toLowerCase();
    const items = SLASH_COMMANDS.filter((c) => c.cmd.slice(1).trim().startsWith(q)).map((c) => ({
      label: c.cmd.trim(),
      hint: c.hint,
    }));
    return items.length ? { title: 'Commands', items, hi } : null;
  }
  const at = input.match(/@([\w./-]*)$/);
  if (at) {
    const files = contextFiles.filter((f) => f.toLowerCase().includes(at[1].toLowerCase()));
    return { title: 'Context files', items: files.slice(0, 8).map((f) => ({ label: f, hint: 'context' })), hi };
  }
  return null;
}
export function buildSettingsOverlay(args: {
  open: boolean;
  settings: CliSettings;
  selected: number;
  editing: boolean;
  editBuffer: string;
}): TuiSettingsOverlay | null {
  if (!args.open) return null;
  return {
    rows: SETTINGS_FIELDS.map((f) => ({
      label: f.label,
      value: f.key === 'apiKey' ? maskKey(args.settings.apiKey) : String(args.settings[f.key]),
    })),
    selected: args.selected,
    editing: args.editing,
    editBuffer: args.editBuffer,
  };
}
