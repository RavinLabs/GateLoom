import type { RunStore } from '../../core/store.js';
import type { ScanRun } from '../../types.js';
import type { CliSettings } from '../commands/settings.js';
import { slotModel } from '../commands/settings.js';
import type { TuiSessionSummary } from '../commands/sessionStore.js';
import type { TuiMenuState, TuiSessionsOverlay, TuiSettingsOverlay } from './tuiRender.js';

export const SLASH_COMMANDS = [
  { cmd: '/scan ', hint: 'scan a repo URL or local path' },
  { cmd: '/findings', hint: 'list findings for the active scan' },
  { cmd: '/chains', hint: 'list cross-file risk chains' },
  { cmd: '/audit', hint: 'SHA-256 audit chain status & head hash' },
  { cmd: '/explain ', hint: 'explain a chain/rule (CF-001, GH-002…)' },
  { cmd: '/export diff', hint: 'export verified unified diff' },
  { cmd: '/export audit', hint: 'export SHA-256 audit JSON' },
  { cmd: '/sessions', hint: 'browse, switch, or delete saved sessions' },
  { cmd: '/new', hint: 'open a new session tab (Ctrl+N)' },
  { cmd: '/close', hint: 'close current session tab (Ctrl+W)' },
  { cmd: '/clear', hint: 'clear visible transcript' },
  { cmd: '/models', hint: 'discover and pick a live LLM model (Ctrl+P)' },
  { cmd: '/provider', hint: 'pick from 31 LLM providers' },
  { cmd: '/thinking ', hint: 'set effort (minimal|low|medium|high|xhigh|max)' },
  { cmd: '/settings', hint: 'open searchable settings overlay (Ctrl+,)' },
  { cmd: '/history', hint: 'list saved scan runs' },
  { cmd: '/pr-gate ', hint: 'native PR Gate Check Run (--dry-run supported)' },
  { cmd: '/reachability ', hint: 'AST dependency reachability for OSV-CVE' },
  { cmd: '/supply-chain ', hint: 'typosquats, install scripts & obfuscation' },
  { cmd: '/polyglot-sast ', hint: 'multi-language SAST (TS/JS, Py, Go, Java, Rust, C/C++)' },
  { cmd: '/rules ', hint: 'evaluate .gateloom/rules.yml org policy DSL' },
  { cmd: '/ci-harden ', hint: 'CI runner egress/tampering audit & snippet' },
  { cmd: '/login ', hint: 'sign in via browser (GitHub OAuth) to link CLI & TUI' },
  { cmd: '/logout', hint: 'clear saved CLI/TUI server session token' },
  { cmd: '/compact', hint: 'compact conversation context into a structured checkpoint' },
  { cmd: '/connect github', hint: 'native gh CLI login/status' },
  { cmd: '/doctor', hint: 'runtime, provider and gh status' },
  { cmd: '/update', hint: 'check, download & install latest GateLoom release' },
  { cmd: '/help', hint: 'show GateLoom commands & shortcuts' },
  { cmd: '/exit', hint: 'quit GateLoom TUI' },
];

export type SettingFieldKind = 'text' | 'effort' | 'toggle';

export interface SettingFieldDef {
  key: keyof CliSettings;
  group: 'Provider & Models' | 'Display & Session';
  label: string;
  description: string;
  kind: SettingFieldKind;
  cycle?: boolean;
}

export const SETTINGS_FIELDS: SettingFieldDef[] = [
  {
    key: 'baseUrl',
    group: 'Provider & Models',
    label: 'Base URL',
    description: 'OpenAI-compatible endpoint used for model discovery and live advisor calls',
    kind: 'text',
  },
  {
    key: 'apiKey',
    group: 'Provider & Models',
    label: 'API key',
    description: 'Stored locally in ~/.gateloom/settings.json (masked on screen)',
    kind: 'text',
  },
  {
    key: 'model',
    group: 'Provider & Models',
    label: 'Model',
    description: 'Default model ID used at medium thinking effort',
    kind: 'text',
  },
  {
    key: 'fastModel',
    group: 'Provider & Models',
    label: 'Fast model',
    description: 'Optional lighter model used at minimal or low effort',
    kind: 'text',
  },
  {
    key: 'strongModel',
    group: 'Provider & Models',
    label: 'Strong model',
    description: 'Optional stronger model used at high, xhigh, or max effort',
    kind: 'text',
  },
  {
    key: 'effort',
    group: 'Provider & Models',
    label: 'Effort',
    description: 'Thinking effort slot & reasoning_effort hint for supported models',
    kind: 'effort',
    cycle: true,
  },
  {
    key: 'showContext',
    group: 'Display & Session',
    label: 'Context pane',
    description: 'Default visibility of the right workspace & recent scans sidebar (Ctrl+O)',
    kind: 'toggle',
    cycle: true,
  },
  {
    key: 'showTimestamps',
    group: 'Display & Session',
    label: 'Timestamps',
    description: 'Show HH:MM timestamps next to messages in the active transcript',
    kind: 'toggle',
    cycle: true,
  },
  {
    key: 'showTabBar',
    group: 'Display & Session',
    label: 'Tab bar',
    description: 'Show top multi-session tab bar with clickable close (×) and new (+)',
    kind: 'toggle',
    cycle: true,
  },
  {
    key: 'showHomeHints',
    group: 'Display & Session',
    label: 'Prompt hints',
    description: 'Show quick slash-command links and tip row on the home screen',
    kind: 'toggle',
    cycle: true,
  },
];

export function filterSettingsFields(search: string): Array<{ field: SettingFieldDef; index: number }> {
  const q = search.trim().toLowerCase();
  return SETTINGS_FIELDS.map((field, index) => ({ field, index })).filter(({ field }) => {
    if (!q) return true;
    return `${field.group} ${field.label} ${field.description} ${field.key}`.toLowerCase().includes(q);
  });
}

export function maskKey(key: string): string {
  if (!key) return '(empty — server env / deterministic)';
  return key.length > 4 ? `••••${key.slice(-4)}` : '••••';
}

export function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'just now';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days}d ago`;
  return new Date(ts).toISOString().slice(0, 10);
}

export function buildContextLines(args: {
  sessionId: string;
  settings: CliSettings;
  lastRun?: ScanRun;
  store: RunStore;
}): string[] {
  const { sessionId, settings, lastRun, store } = args;
  const lines: string[] = [`session ${sessionId.slice(0, 24)}`, `model ${slotModel(settings) || 'deterministic'} · ${settings.effort}`];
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

export function matchSlashCommands(query: string): Array<{ label: string; hint: string }> {
  const q = query.trim().toLowerCase();
  const prefix = SLASH_COMMANDS.filter((c) => c.cmd.slice(1).trim().toLowerCase().startsWith(q));
  const substring = q
    ? SLASH_COMMANDS.filter(
        (c) =>
          !c.cmd.slice(1).trim().toLowerCase().startsWith(q) &&
          `${c.cmd} ${c.hint}`.toLowerCase().includes(q)
      )
    : [];
  return [...prefix, ...substring].map((c) => ({ label: c.cmd.trim(), hint: c.hint }));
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
    const items = matchSlashCommands(input.slice(1));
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
  search?: string;
}): TuiSettingsOverlay | null {
  if (!args.open) return null;
  const search = args.search ?? '';
  const filtered = filterSettingsFields(search);
  const clampedSel = filtered.length === 0 ? 0 : Math.max(0, Math.min(args.selected, filtered.length - 1));
  return {
    search,
    selected: clampedSel,
    editing: args.editing,
    editBuffer: args.editBuffer,
    rows: filtered.map(({ field }) => ({
      group: field.group,
      label: field.label,
      description: field.description,
      kind: field.kind,
      value:
        field.key === 'apiKey'
          ? maskKey(args.settings.apiKey)
          : field.kind === 'toggle'
            ? args.settings[field.key]
              ? 'on'
              : 'off'
            : String(args.settings[field.key] ?? ''),
    })),
  };
}

export function filterSessionsList(sessions: TuiSessionSummary[], search: string): TuiSessionSummary[] {
  const q = search.trim().toLowerCase();
  if (!q) return sessions;
  return sessions.filter((s) => `${s.title} ${s.id}`.toLowerCase().includes(q));
}

export function buildSessionsOverlay(args: {
  open: boolean;
  sessions: TuiSessionSummary[];
  currentSessionId: string;
  selected: number;
  search: string;
}): TuiSessionsOverlay | null {
  if (!args.open) return null;
  const filtered = filterSessionsList(args.sessions, args.search);
  const clampedSel = filtered.length === 0 ? 0 : Math.max(0, Math.min(args.selected, filtered.length - 1));
  return {
    search: args.search,
    selected: clampedSel,
    items: filtered.map((s) => ({
      id: s.id,
      title: s.title || 'New session',
      meta: `${s.messageCount} msg${s.messageCount === 1 ? '' : 's'} · ${formatRelativeTime(s.updatedAt)}`,
      active: s.id === args.currentSessionId,
    })),
  };
}
