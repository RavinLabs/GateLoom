import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let cachedVersion: string | null = null;
/** Reads the live server/package.json version once so TUI status & hit-test stay in sync. */
export function getCliVersion(): string {
  if (cachedVersion) return cachedVersion;
  try {
    const dir = path.dirname(fileURLToPath(import.meta.url));
    const pkg = JSON.parse(fs.readFileSync(path.resolve(dir, '../../../package.json'), 'utf8')) as { version?: string };
    cachedVersion = pkg.version ? `v${pkg.version}` : 'v0.0.0';
  } catch {
    cachedVersion = 'v0.0.0';
  }
  return cachedVersion;
}

export interface TuiMessageView {
  role: 'user' | 'assistant';
  text: string;
  ts?: number;
}
export interface TuiMenuState {
  title: string;
  items: Array<{ label: string; hint: string }>;
  hi: number;
}
export interface TuiSettingsRow {
  group: string;
  label: string;
  value: string;
  description: string;
  kind: 'text' | 'effort' | 'toggle';
}
export interface TuiSettingsOverlay {
  search: string;
  rows: TuiSettingsRow[];
  selected: number;
  editing: boolean;
  editBuffer: string;
}
export interface TuiSessionsOverlay {
  search: string;
  items: Array<{ id: string; title: string; meta: string; active: boolean }>;
  selected: number;
}
export interface TuiTabView {
  title: string;
  active: boolean;
}
export interface TuiFrameState {
  title: string;
  sessionId: string;
  model: string;
  effort: string;
  workspace: string;
  messages: TuiMessageView[];
  input: string;
  cursor: number;
  busy: boolean;
  scrollOffset: number;
  showContext: boolean;
  showTimestamps?: boolean;
  showTabBar?: boolean;
  showHomeHints?: boolean;
  contextLines: string[];
  menu: TuiMenuState | null;
  settingsOverlay: TuiSettingsOverlay | null;
  sessionsOverlay?: TuiSessionsOverlay | null;
  tabs?: TuiTabView[];
  helpOpen?: boolean;
  width: number;
  height: number;
  color: boolean;
}

const ANSI_RE = /\x1b\[[0-9;]*m/g;

function visLen(s: string): number {
  return s.replace(ANSI_RE, '').length;
}

function padVis(s: string, width: number): string {
  const len = visLen(s);
  return len >= width ? s : s + ' '.repeat(width - len);
}

/** ANSI-safe truncation that never slices mid-escape sequence. */
function sliceVis(text: string, maxWidth: number): string {
  if (maxWidth <= 0) return '';
  let out = '';
  let vis = 0;
  let i = 0;
  let sawAnsi = false;
  while (i < text.length && vis < maxWidth) {
    if (text[i] === '\x1b' && text[i + 1] === '[') {
      const end = text.indexOf('m', i);
      if (end !== -1) {
        out += text.slice(i, end + 1);
        i = end + 1;
        sawAnsi = true;
        continue;
      }
    }
    out += text[i];
    vis += 1;
    i += 1;
  }
  return sawAnsi ? `${out}\x1b[0m` : out;
}

function centerLine(text: string, width: number): string {
  const len = visLen(text);
  if (len >= width) return sliceVis(text, width);
  const left = Math.floor((width - len) / 2);
  return ' '.repeat(left) + text + ' '.repeat(width - len - left);
}

function wrapText(text: string, width: number): string[] {
  const w = Math.max(10, width);
  const out: string[] = [];
  for (const paragraph of text.split('\n')) {
    if (paragraph.length === 0) {
      out.push('');
      continue;
    }
    let line = '';
    for (const word of paragraph.split(' ')) {
      if (line.length > 0 && line.length + 1 + word.length > w) {
        out.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
      while (line.length > w) {
        out.push(line.slice(0, w));
        line = line.slice(w);
      }
    }
    out.push(line);
  }
  return out;
}

function fmtClock(ts?: number): string {
  if (!ts) return '';
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

interface Theme {
  reset: string;
  bold: string;
  dim: string;
  text: string;
  muted: string;
  faint: string;
  accent: string;
  green: string;
  amber: string;
  surface: string;
  surfaceHi: string;
  border: string;
  rev: string;
}

function theme(color: boolean): Theme {
  if (!color) {
    return {
      reset: '', bold: '', dim: '', text: '', muted: '', faint: '',
      accent: '', green: '', amber: '', surface: '', surfaceHi: '', border: '', rev: '',
    };
  }
  return {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    text: '\x1b[38;2;229;231;235m',
    muted: '\x1b[38;2;148;163;184m',
    faint: '\x1b[38;2;100;116;139m',
    accent: '\x1b[38;2;56;189;248m',
    green: '\x1b[38;2;74;222;128m',
    amber: '\x1b[38;2;251;191;36m',
    surface: '\x1b[48;2;24;27;34m',
    surfaceHi: '\x1b[48;2;32;39;52m',
    border: '\x1b[38;2;51;65;85m',
    rev: '\x1b[7m',
  };
}

/** Original GateLoom block wordmark (2-tone: crisp white "GATE" + sky-blue "LOOM"). */
const LOGO_GATE = [
  ' ██████   █████  ████████ ███████',
  '██       ██   ██    ██    ██     ',
  '██   ███ ███████    ██    █████  ',
  '██    ██ ██   ██    ██    ██     ',
  ' ██████  ██   ██    ██    ███████',
];
const LOGO_LOOM = [
  '██       ██████   ██████  ███    ███',
  '██      ██    ██ ██    ██ ████  ████',
  '██      ██    ██ ██    ██ ██ ████ ██',
  '██      ██    ██ ██    ██ ██  ██  ██',
  '███████  ██████   ██████  ██      ██',
];

function renderWordmark(width: number, t: Theme): string[] {
  if (width >= 76) {
    return LOGO_GATE.map((g, i) =>
      centerLine(`${t.bold}${t.text}${g}${t.reset}  ${t.bold}${t.accent}${LOGO_LOOM[i]}${t.reset}`, width)
    );
  }
  return [
    centerLine(`${t.bold}${t.text}GATE${t.accent}LOOM${t.reset}`, width),
  ];
}

/** Replaces every SGR reset with reset + active background so card fills stay seamless. */
function withBg(text: string, bg: string): string {
  if (!bg) return text;
  return bg + text.replaceAll('\x1b[0m', `\x1b[0m${bg}`);
}

/** Renders the signature elevated dark prompt card with a thick cyan left bar. */
function renderPromptCard(state: TuiFrameState, cardW: number, t: Theme): string[] {
  const innerW = Math.max(20, cardW - 4);
  const bg = t.surface;
  const bar = `${bg}${t.accent}┃${t.reset}${bg}`;
  const modelText = state.model ? state.model : 'deterministic';

  const inputChars = [...state.input];
  const before = inputChars.slice(0, state.cursor).join('');
  const at = inputChars[state.cursor] ?? ' ';
  const after = inputChars.slice(state.cursor + 1).join('');

  const inputRow =
    state.input.length === 0
      ? ` ${t.rev} ${t.reset} ${t.faint}Ask anything…  "scan ."  or type / for commands${t.reset}`
      : ` ${t.text}${before}${t.rev}${at}${t.reset}${t.text}${after}${t.reset}`;

  const metaLeft = ` ${t.accent}Scan${t.reset}  ${t.text}${modelText}${t.reset}  ${t.faint}· ${state.effort}${t.reset}`;
  const metaRight = `${t.faint}tab effort  ctrl+p models${t.reset} `;
  const metaGap = Math.max(1, innerW - visLen(metaLeft) - visLen(metaRight));
  const metaRow = sliceVis(`${metaLeft}${' '.repeat(metaGap)}${metaRight}`, innerW);

  const makeRow = (content: string) => {
    const padded = padVis(sliceVis(content, innerW), innerW);
    return `${bar}${withBg(padded, bg)}   ${t.reset}`;
  };

  return [
    makeRow(''),
    makeRow(inputRow),
    makeRow(''),
    makeRow(metaRow),
  ];
}

/** Renders floating rounded overlay for Help, Sessions, Settings, Commands, Providers, or Models. */
function renderOverlay(state: TuiFrameState, boxW: number, t: Theme): string[] {
  const innerW = Math.max(24, boxW - 2);
  const bg = t.surface;
  const lines: string[] = [];

  const top = (title: string) => {
    const label = ` ${t.bold}${t.accent}${title}${t.reset}${t.border} `;
    const fill = Math.max(0, innerW - visLen(` ${title} `));
    return `${withBg(`${t.border}╭${label}${'─'.repeat(fill)}╮`, bg)}${t.reset}`;
  };
  const row = (content: string, active = false) => {
    const rbg = active ? t.surfaceHi : bg;
    const prefix = active ? `${t.accent}┃${t.reset}` : `${t.border}│${t.reset}`;
    const body = padVis(sliceVis(content, innerW), innerW);
    return `${withBg(`${prefix}${body}${t.border}│`, rbg)}${t.reset}`;
  };
  const bottom = () => `${withBg(`${t.border}╰${'─'.repeat(innerW)}╯`, bg)}${t.reset}`;

  if (state.helpOpen) {
    lines.push(top('Keyboard shortcuts · F1 / esc close'));
    const shortcuts: Array<[string, string]> = [
      ['enter', 'send / select'],
      ['/', 'commands menu (substring search)'],
      ['@', 'context files menu'],
      ['tab', 'cycle thinking effort'],
      ['ctrl+p', 'model picker'],
      ['ctrl+,', 'searchable settings'],
      ['/sessions', 'browse & resume past sessions'],
      ['ctrl+o', 'toggle context pane'],
      ['ctrl+n / ctrl+w', 'new / close tab (or click ×)'],
      ['alt+1..9', 'switch tab'],
      ['up/down', 'history (or menu)'],
      ['ctrl+a/e', 'line start/end'],
      ['ctrl+u/k', 'clear line / kill to end'],
      ['ctrl+left/right', 'jump words'],
      ['alt+backspace', 'delete word back'],
      ['pgup/pgdn', 'scroll transcript'],
      ['ctrl+l', 'redraw'],
      ['ctrl+c', 'cancel, then quit'],
    ];
    for (const [k, desc] of shortcuts) lines.push(row(` ${t.accent}${k.padEnd(18)}${t.reset} ${t.text}${desc}${t.reset}`));
    lines.push(bottom());
    return lines;
  }

  if (state.sessionsOverlay) {
    const ov = state.sessionsOverlay;
    lines.push(top('Sessions'));
    const searchLeft = ov.search
      ? ` ${t.text}${ov.search}${t.rev} ${t.reset}`
      : ` ${t.rev} ${t.reset}${t.faint}Search sessions${t.reset}`;
    const searchRight = `${t.faint}esc${t.reset} `;
    const gap = Math.max(1, innerW - visLen(searchLeft) - visLen(searchRight));
    lines.push(row(`${searchLeft}${' '.repeat(gap)}${searchRight}`));
    lines.push(row(`${t.border}${'─'.repeat(innerW)}${t.reset}`));

    if (ov.items.length === 0) {
      lines.push(row(` ${t.faint}No matching saved sessions.${t.reset}`));
    } else {
      const maxVis = Math.min(10, Math.max(3, state.height - 14));
      const start = Math.max(0, Math.min(ov.selected - Math.floor(maxVis / 2), ov.items.length - maxVis));
      ov.items.slice(start, start + maxVis).forEach((item, idx) => {
        const sel = start + idx === ov.selected;
        const dot = item.active ? `${t.green}●${t.reset} ` : '  ';
        const meta = `${item.meta} `;
        const titleW = Math.max(10, innerW - visLen(meta) - 4);
        const title = padVis(sliceVis(`${sel ? `${t.bold}${t.text}` : t.text}${item.title}${t.reset}`, titleW), titleW);
        lines.push(row(` ${dot}${title} ${t.faint}${meta}${t.reset}`, sel));
      });
    }
    lines.push(row(`${t.border}${'─'.repeat(innerW)}${t.reset}`));
    lines.push(row(` ${t.faint}enter open  ctrl+d delete  ctrl+n new  esc close${t.reset}`));
    lines.push(bottom());
    return lines;
  }

  if (state.settingsOverlay) {
    const ov = state.settingsOverlay;
    lines.push(top('Settings'));
    const searchLeft = ov.search
      ? ` ${t.text}${ov.search}${t.rev} ${t.reset}`
      : ` ${t.rev} ${t.reset}${t.faint}Search settings${t.reset}`;
    const searchRight = `${t.faint}esc${t.reset} `;
    const sGap = Math.max(1, innerW - visLen(searchLeft) - visLen(searchRight));
    lines.push(row(`${searchLeft}${' '.repeat(sGap)}${searchRight}`));

    if (ov.rows.length === 0) {
      lines.push(row(''));
      lines.push(row(` ${t.faint}No matching settings for "${ov.search}".${t.reset}`));
    } else {
      let lastGroup = '';
      ov.rows.forEach((r, i) => {
        if (r.group !== lastGroup) {
          lines.push(row(''));
          lines.push(row(` ${t.bold}${t.faint}${r.group}${t.reset}`));
          lastGroup = r.group;
        }
        const sel = i === ov.selected;
        const isCycle = r.kind === 'effort' || r.kind === 'toggle';
        const formattedVal = sel && ov.editing
          ? `${t.bold}${t.text}${ov.editBuffer}${t.rev} ${t.reset}`
          : isCycle
            ? sel
              ? `${t.accent}< ${r.value} >${t.reset}`
              : `${t.muted}${r.value}${t.reset}`
            : `${sel ? t.text : t.muted}${r.value}${t.reset}`;
        const labelText = ` ${sel ? `${t.bold}${t.text}` : t.text}${r.label}${t.reset}`;
        const valText = `${formattedVal} `;
        const rowGap = Math.max(2, innerW - visLen(labelText) - visLen(valText));
        lines.push(row(`${labelText}${' '.repeat(rowGap)}${valText}`, sel));
      });
      const active = ov.rows[ov.selected];
      lines.push(row(''));
      if (active) {
        lines.push(row(` ${t.faint}${sliceVis(active.description, innerW - 2)}${t.reset}`));
      }
    }
    lines.push(row(` ${t.faint}↑↓ move  ←→/enter change  type to search  esc close${t.reset}`));
    lines.push(bottom());
    return lines;
  }

  if (state.menu) {
    const m = state.menu;
    lines.push(top(m.title));
    const maxVis = Math.min(10, Math.max(2, state.height - 12));
    const start = Math.max(0, Math.min(m.hi - Math.floor(maxVis / 2), m.items.length - maxVis));
    const slice = m.items.slice(start, start + maxVis);
    slice.forEach((item, idx) => {
      const sel = start + idx === m.hi;
      const lbl = `${sel ? `${t.accent}▸${t.reset}` : ' '} ${padVis(`${sel ? `${t.bold}${t.text}` : t.text}${item.label}${t.reset}`, 24)} ${t.faint}${item.hint}${t.reset}`;
      lines.push(row(` ${lbl}`, sel));
    });
    if (m.items.length === 0) lines.push(row(`   ${t.faint}(none)${t.reset}`));
    lines.push(bottom());
  }
  return lines;
}

function renderTabBar(state: TuiFrameState, width: number, t: Theme): string {
  const tabs = state.tabs ?? [{ title: state.title || 'New session', active: true }];
  const pieces = tabs.map((tab, idx) => {
    const short = sliceVis(tab.title || 'New session', 18);
    const label = ` ${idx + 1}: ${short} `;
    const closeGlyph = tab.active ? `${t.muted}× ${t.reset}` : `${t.faint}× ${t.reset}`;
    return tab.active
      ? `${t.surfaceHi}${t.bold}${t.text}${label}${t.reset}${t.surfaceHi}${closeGlyph}${t.reset}`
      : `${t.surface}${t.faint}${label}${closeGlyph}${t.reset}`;
  });
  const plusBtn = `${t.surface}${t.accent} + ${t.reset}`;
  const brand = `${t.surface}${t.bold}${t.accent} ◆ GateLoom TUI ${t.reset}${t.border}│${t.reset}`;
  const left = `${brand}${pieces.join(`${t.border}│${t.reset}`)}${t.border}│${t.reset}${plusBtn}`;
  const right = `${t.faint}ctrl+n new · ctrl+w close · /sessions${t.reset} `;
  const gap = Math.max(1, width - visLen(left) - visLen(right));
  return sliceVis(`${left}${' '.repeat(gap)}${right}`, width);
}

function renderStatusBar(state: TuiFrameState, width: number, t: Theme): string {
  const ws = state.workspace && state.workspace !== 'none' ? state.workspace : process.cwd().replace(process.env.HOME ?? '', '~');
  const left = ` ${t.bold}${t.accent}◆${t.reset} ${t.text}gateloom${t.reset}  ${t.faint}${sliceVis(ws, Math.floor(width * 0.42))}${t.reset}`;
  const right = `${t.faint}ctrl+, settings  ctrl+o context  ctrl+c quit  ${getCliVersion()}${t.reset} `;
  const gap = Math.max(1, width - visLen(left) - visLen(right));
  return sliceVis(`${left}${' '.repeat(gap)}${right}`, width);
}

/**
 * Renders one full-screen GateLoom TUI frame.
 */
export function renderTui(state: TuiFrameState): string {
  const width = Math.max(44, state.width);
  const height = Math.max(14, state.height);
  const t = theme(state.color);
  const showTabBar = state.showTabBar !== false;
  const showHomeHints = state.showHomeHints !== false;
  const showTimestamps = state.showTimestamps === true;
  const isHome = state.messages.length === 0 && !state.busy && !state.showContext;

  const topChrome: string[] = showTabBar
    ? [renderTabBar(state, width, t), `${t.border}${'─'.repeat(width)}${t.reset}`]
    : [];

  // ── HOME / START SCREEN ──────────────────────────────────────────────────
  if (isHome) {
    const cardW = Math.min(82, width - 6);
    const padLeft = ' '.repeat(Math.max(0, Math.floor((width - cardW) / 2)));
    const logo = renderWordmark(width, t);
    const subtitle = centerLine(`${t.faint}cross-file CI/CD & container risk verification${t.reset}`, width);
    const card = renderPromptCard(state, cardW, t).map((l) => padLeft + l);
    const overlay = renderOverlay(state, cardW, t).map((l) => padLeft + l);
    const tip = centerLine(
      `${t.amber}●${t.reset} ${t.muted}Tip${t.reset}  ${t.faint}Type ${t.accent}/sessions${t.faint} to resume history, ${t.accent}/provider${t.faint} for 31 providers, or ${t.accent}/settings${t.reset}`,
      width
    );
    const quickBar = centerLine(
      `${t.accent}/scan${t.reset} ${t.faint}·${t.reset} ${t.accent}/sessions${t.reset} ${t.faint}·${t.reset} ${t.accent}/provider${t.reset} ${t.faint}·${t.reset} ${t.accent}/models${t.reset} ${t.faint}·${t.reset} ${t.accent}/settings${t.reset} ${t.faint}·${t.reset} ${t.accent}/help${t.reset}`,
      width
    );
    const statusBar = renderStatusBar(state, width, t);

    const contentLines = [
      ...logo,
      '',
      subtitle,
      '',
      ...overlay,
      ...card,
      ...(showHomeHints ? ['', quickBar, '', tip] : []),
    ];

    const spare = Math.max(0, height - topChrome.length - 1 - contentLines.length);
    const topPad = Math.max(0, Math.floor(spare * 0.44));
    const frame: string[] = [...topChrome];
    for (let i = 0; i < topPad; i++) frame.push('');
    frame.push(...contentLines);
    while (frame.length < height - 1) frame.push('');
    frame.push(statusBar);
    return frame.slice(0, height).join('\r\n');
  }

  // ── ACTIVE CHAT / WORKSPACE VIEW ─────────────────────────────────────────
  const showCtx = state.showContext && width >= 78;
  const mainW = showCtx ? Math.floor(width * 0.68) : width;
  const ctxW = width - mainW - 1;

  const cardW = Math.min(78, Math.max(32, mainW - 4));
  const cardPad = ' '.repeat(Math.max(0, Math.floor((mainW - cardW) / 2)));
  const overlay = renderOverlay(state, cardW, t).map((l) => cardPad + l);
  const card = renderPromptCard(state, cardW, t).map((l) => cardPad + l);
  const statusBar = renderStatusBar(state, width, t);

  const bodyH = Math.max(2, height - topChrome.length - overlay.length - card.length - 1);

  // Build styled transcript
  const transcript: string[] = [];
  for (const m of state.messages) {
    const stamp = showTimestamps && m.ts ? `${t.faint}${fmtClock(m.ts)} ${t.reset}` : '';
    const stampW = stamp ? 6 : 0;
    if (m.role === 'user') {
      const wrapped = wrapText(m.text, Math.max(12, mainW - 8 - stampW));
      wrapped.forEach((w, i) => {
        const prefix = i === 0 ? stamp : ' '.repeat(stampW);
        transcript.push(`  ${t.surface}${t.accent}┃${t.reset}${t.surface} ${padVis(`${prefix}${t.text}${w}${t.reset}`, Math.max(10, mainW - 7))}${t.surface} ${t.reset}`);
      });
    } else {
      const wrapped = wrapText(m.text, Math.max(12, mainW - 6 - stampW));
      wrapped.forEach((w, i) => {
        transcript.push(i === 0 ? `  ${t.green}◆${t.reset} ${stamp}${t.text}${w}${t.reset}` : `    ${' '.repeat(stampW)}${t.text}${w}${t.reset}`);
      });
    }
    transcript.push('');
  }
  if (state.busy) transcript.push(`  ${t.amber}◐ Agents working…${t.reset}`);

  const startLine = Math.max(0, transcript.length - bodyH - state.scrollOffset);
  const visible = transcript.slice(startLine, startLine + bodyH);
  while (visible.length < bodyH) visible.push('');

  const frame: string[] = [...topChrome];
  for (let i = 0; i < bodyH; i++) {
    const left = padVis(sliceVis(visible[i] ?? '', mainW), mainW);
    if (showCtx) {
      const rawCtx = state.contextLines[i] ?? '';
      const styledCtx = rawCtx.endsWith(':')
        ? ` ${t.bold}${t.accent}${rawCtx}${t.reset}`
        : ` ${t.faint}${rawCtx}${t.reset}`;
      const right = padVis(sliceVis(styledCtx, ctxW), ctxW);
      frame.push(`${left}${t.border}│${t.reset}${right}`);
    } else {
      frame.push(left);
    }
  }
  frame.push(...overlay);
  frame.push(...card);
  frame.push(statusBar);
  return frame.slice(0, height).join('\r\n');
}
