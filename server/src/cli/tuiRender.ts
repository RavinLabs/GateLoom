export interface TuiMessageView {
  role: 'user' | 'assistant';
  text: string;
}
export interface TuiMenuState {
  title: string;
  items: Array<{ label: string; hint: string }>;
  hi: number;
}
export interface TuiSettingsOverlay {
  rows: Array<{ label: string; value: string }>;
  selected: number;
  editing: boolean;
  editBuffer: string;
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
  contextLines: string[];
  menu: TuiMenuState | null;
  settingsOverlay: TuiSettingsOverlay | null;
  width: number;
  height: number;
  color: boolean;
}

const ANSI_RE = /\x1b\[[0-9;]*m/g;

function visibleLen(text: string): number {
  return text.replace(ANSI_RE, '').length;
}

function padEndVisible(text: string, width: number): string {
  const len = visibleLen(text);
  if (len >= width) return text;
  return text + ' '.repeat(width - len);
}

/** ANSI-safe truncation that never slices mid-escape sequence. */
function sliceVisible(text: string, maxWidth: number): string {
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

interface Palette {
  reset: string;
  bold: string;
  dim: string;
  cyan: string;
  green: string;
  amber: string;
  red: string;
  border: string;
  rev: string;
}

function palette(color: boolean): Palette {
  if (!color) {
    return { reset: '', bold: '', dim: '', cyan: '', green: '', amber: '', red: '', border: '', rev: '' };
  }
  return {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    cyan: '\x1b[36m',
    green: '\x1b[32m',
    amber: '\x1b[33m',
    red: '\x1b[31m',
    border: '\x1b[90m',
    rev: '\x1b[7m',
  };
}

function buildBoxTop(title: string, innerWidth: number, c: Palette): string {
  const label = title ? ` ${c.bold}${c.cyan}${title}${c.reset}${c.border} ` : '';
  const fill = Math.max(0, innerWidth - (title ? visibleLen(` ${title} `) : 0));
  return `${c.border}╭${label}${'─'.repeat(fill)}╮${c.reset}`;
}

function buildBoxBottom(innerWidth: number, c: Palette): string {
  return `${c.border}╰${'─'.repeat(Math.max(0, innerWidth))}╯${c.reset}`;
}

function buildBoxRow(content: string, innerWidth: number, c: Palette): string {
  const clipped = sliceVisible(content, innerWidth);
  return `${c.border}│${c.reset}${padEndVisible(clipped, innerWidth)}${c.border}│${c.reset}`;
}

function transcriptLines(state: TuiFrameState, width: number, c: Palette): string[] {
  if (state.messages.length === 0 && !state.busy) {
    const out: string[] = [
      '',
      `  ${c.bold}${c.cyan}◆ GateLoom${c.reset} ${c.dim}— Cross-File CI/CD & Container Risk Engine${c.reset}`,
      '',
      `  ${c.dim}Quick commands:${c.reset}`,
      `    ${c.cyan}/scan <url|path>${c.reset}  ${c.dim}Scan a GitHub repo or local folder${c.reset}`,
      `    ${c.cyan}/provider${c.reset}         ${c.dim}Pick from 31 OpenAI-compatible LLM providers${c.reset}`,
      `    ${c.cyan}/models${c.reset}           ${c.dim}Discover live models from your provider${c.reset}`,
      `    ${c.cyan}/thinking <lvl>${c.reset}   ${c.dim}Set reasoning effort (low / medium / high…)${c.reset}`,
      `    ${c.cyan}/settings${c.reset}         ${c.dim}Configure endpoint, API key & models (Ctrl+,)${c.reset}`,
      `    ${c.cyan}/help${c.reset}             ${c.dim}List all GateLoom commands & shortcuts${c.reset}`,
      '',
      `  ${c.dim}Type a natural-language request or use ${c.cyan}@file${c.dim} to attach workspace files.${c.reset}`,
    ];
    return out;
  }

  const lines: string[] = [];
  for (const m of state.messages) {
    if (m.role === 'user') {
      const wrapped = wrapText(m.text, Math.max(10, width - 4));
      wrapped.forEach((w, i) => {
        lines.push(i === 0 ? ` ${c.cyan}${c.bold}❯${c.reset} ${c.bold}${w}${c.reset}` : `   ${c.bold}${w}${c.reset}`);
      });
    } else {
      const wrapped = wrapText(m.text, Math.max(10, width - 4));
      wrapped.forEach((w, i) => {
        lines.push(i === 0 ? ` ${c.green}◆${c.reset} ${w}` : `   ${w}`);
      });
    }
    lines.push('');
  }
  if (state.busy) lines.push(` ${c.amber}◐ Agents working…${c.reset}`);
  return lines;
}

/** Renders one full, ANSI-safe, rounded-box TUI frame. */
export function renderTui(state: TuiFrameState): string {
  const width = Math.max(40, state.width);
  const height = Math.max(12, state.height);
  const c = palette(state.color);
  const innerW = Math.max(10, width - 2);

  // Header line
  const modelLabel = state.model ? `${c.cyan}${state.model}${c.reset}` : `${c.dim}deterministic${c.reset}`;
  const wsLabel = state.workspace && state.workspace !== 'none' ? state.workspace : 'no scan';
  const headerLeft = ` ${c.bold}${c.cyan}◆ GateLoom TUI${c.reset} ${c.dim}·${c.reset} ${sliceVisible(state.title, 26)}`;
  const headerRight = `${modelLabel} ${c.dim}· ${state.effort} · ${sliceVisible(wsLabel, 24)}${c.reset} `;
  const gap = Math.max(1, width - visibleLen(headerLeft) - visibleLen(headerRight));
  const header = sliceVisible(`${headerLeft}${' '.repeat(gap)}${headerRight}`, width);

  // Optional floating overlay / menu box
  const menuLines: string[] = [];
  if (state.settingsOverlay) {
    const ov = state.settingsOverlay;
    menuLines.push(buildBoxTop('Settings · ↑↓ select · enter edit/cycle · esc close', innerW, c));
    ov.rows.forEach((row, i) => {
      const selected = i === ov.selected;
      const prefix = selected ? `${c.cyan}▸${c.reset} ` : '  ';
      const val = selected && ov.editing ? `${c.bold}${ov.editBuffer}${c.rev} ${c.reset}` : row.value;
      const line = `${prefix}${selected ? c.bold : c.dim}${row.label.padEnd(14)}${c.reset} ${val}`;
      menuLines.push(buildBoxRow(line, innerW, c));
    });
    menuLines.push(buildBoxBottom(innerW, c));
  } else if (state.menu) {
    menuLines.push(buildBoxTop(state.menu.title, innerW, c));
    const maxVisible = Math.min(10, Math.max(1, height - 10));
    const start = Math.max(0, Math.min(state.menu.hi - Math.floor(maxVisible / 2), state.menu.items.length - maxVisible));
    const slice = state.menu.items.slice(start, start + maxVisible);
    slice.forEach((item, idx) => {
      const realIdx = start + idx;
      const selected = realIdx === state.menu?.hi;
      const marker = selected ? `${c.cyan}▸${c.reset}` : ' ';
      const lbl = selected ? `${c.bold}${item.label}${c.reset}` : item.label;
      const row = ` ${marker} ${padEndVisible(lbl, 24)} ${c.dim}${item.hint}${c.reset}`;
      menuLines.push(buildBoxRow(row, innerW, c));
    });
    if (state.menu.items.length === 0) {
      menuLines.push(buildBoxRow(`  ${c.dim}(none)${c.reset}`, innerW, c));
    }
    menuLines.push(buildBoxBottom(innerW, c));
  }

  // Dock + footer height calculation
  const inputBoxLines = 3;
  const footerLines = 1;
  const bodyHeight = Math.max(2, height - 2 - menuLines.length - inputBoxLines - footerLines);

  const showCtx = state.showContext && width >= 72;
  const transcriptWidth = showCtx ? Math.floor(width * 0.68) : width;
  const contextWidth = width - transcriptWidth - 1;

  const body = transcriptLines(state, transcriptWidth, c);
  const startLine = Math.max(0, body.length - bodyHeight - state.scrollOffset);
  const visible = body.slice(startLine, startLine + bodyHeight);
  while (visible.length < bodyHeight) visible.push('');

  const frame: string[] = [];
  frame.push(header);
  frame.push(`${c.border}${'─'.repeat(width)}${c.reset}`);

  for (let i = 0; i < bodyHeight; i++) {
    const left = padEndVisible(sliceVisible(visible[i] ?? '', transcriptWidth), transcriptWidth);
    if (showCtx) {
      const rawCtx = state.contextLines[i] ?? '';
      const styledCtx = rawCtx.endsWith(':')
        ? `${c.bold}${c.cyan}${rawCtx}${c.reset}`
        : ` ${c.dim}${rawCtx}${c.reset}`;
      const right = padEndVisible(sliceVisible(styledCtx, contextWidth), contextWidth);
      frame.push(`${left}${c.border}│${c.reset}${right}`);
    } else {
      frame.push(left);
    }
  }

  frame.push(...menuLines);

  // Rounded input box
  frame.push(buildBoxTop('', innerW, c));
  const before = state.input.slice(0, state.cursor);
  const at = state.input.slice(state.cursor, state.cursor + 1) || ' ';
  const after = state.input.slice(state.cursor + 1);
  const inputLine = ` ${c.cyan}${c.bold}❯${c.reset} ${before}${c.rev}${at}${c.reset}${after}`;
  frame.push(buildBoxRow(inputLine, innerW, c));
  frame.push(buildBoxBottom(innerW, c));

  // Status / keybind bar
  const helpText = ` ${c.dim}enter send · ${c.reset}${c.cyan}/${c.reset}${c.dim} commands · ${c.reset}${c.cyan}@${c.reset}${c.dim} files · tab effort · ctrl+m models · ctrl+, settings · ctrl+o context · ctrl+n new · ctrl+c quit${c.reset}`;
  frame.push(sliceVisible(helpText, width));

  return frame.join('\r\n');
}
