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

function wrapText(text: string, width: number): string[] {
  const out: string[] = [];
  for (const paragraph of text.split('\n')) {
    if (paragraph.length === 0) {
      out.push('');
      continue;
    }
    let line = '';
    for (const word of paragraph.split(' ')) {
      if (line.length > 0 && line.length + 1 + word.length > width) {
        out.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
      while (line.length > width) {
        out.push(line.slice(0, width));
        line = line.slice(width);
      }
    }
    out.push(line);
  }
  return out;
}

function transcriptLines(state: TuiFrameState, width: number): string[] {
  const lines: string[] = [];
  for (const m of state.messages) {
    const prefix = m.role === 'user' ? '> ' : '  ';
    const wrapped = wrapText(m.text, Math.max(10, width - prefix.length));
    wrapped.forEach((w, i) => lines.push((i === 0 ? prefix : '  ') + w));
    lines.push('');
  }
  if (state.busy) lines.push('  Agents working…');
  return lines;
}

function padEndVisible(text: string, width: number): string {
  // Strip ANSI for length purposes when measuring.
  const plain = text.replace(/\[[0-9;]*m/g, '');
  if (plain.length >= width) return text;
  return text + ' '.repeat(width - plain.length);
}

/** Renders one full TUI frame (caller writes it after moving cursor home). */
export function renderTui(state: TuiFrameState): string {
  const { width, height } = state;
  const c = state.color
    ? { reset: '[0m', bold: '[1m', dim: '[2m', accent: '[36m', rev: '[7m' }
    : { reset: '', bold: '', dim: '', accent: '', rev: '' };

  const header = `${c.bold}GateLoom TUI${c.reset} · ${state.title} · ${state.sessionId.slice(0, 18)} · ${state.model} · ${state.effort} · ws=${state.workspace}`;
  const help = `${c.dim}enter send · / commands · @ context · tab effort · ctrl+m model · ctrl+, settings · ctrl+o context · ctrl+n new · ctrl+c quit${c.reset}`;

  const menuLines: string[] = [];
  if (state.settingsOverlay) {
    const ov = state.settingsOverlay;
    menuLines.push(`${c.accent}Settings${c.reset} ${c.dim}(↑↓ select · enter edit/cycle · esc close)${c.reset}`);
    ov.rows.forEach((row, i) => {
      const selected = i === ov.selected;
      const cursor = selected ? `${c.rev} ${c.reset}` : '  ';
      const value = selected && ov.editing ? ov.editBuffer : row.value;
      menuLines.push(`${cursor}${row.label}: ${value}${selected && ov.editing ? '▌' : ''}`);
    });
  } else if (state.menu) {
    menuLines.push(`${c.accent}${state.menu.title}${c.reset}`);
    state.menu.items.forEach((item, i) => {
      const marker = i === state.menu?.hi ? '>' : ' ';
      menuLines.push(`${marker} ${item.label}  ${c.dim}${item.hint}${c.reset}`);
    });
    if (state.menu.items.length === 0) menuLines.push('  (none)');
  }

  const dockLines = 3 + menuLines.length;
  const bodyHeight = Math.max(1, height - 2 - dockLines - 1); // header + rule + dock + help

  const transcriptWidth = state.showContext ? Math.floor(width * 0.66) : width;
  let body = transcriptLines(state, transcriptWidth);
  const visible = body.slice(Math.max(0, body.length - bodyHeight - state.scrollOffset));
  while (visible.length < bodyHeight) visible.push('');

  const frame: string[] = [];
  frame.push(padEndVisible(header, width).slice(0, width));
  frame.push('-'.repeat(width));

  const contextWidth = width - transcriptWidth - 1;
  for (let i = 0; i < bodyHeight; i++) {
    let line = padEndVisible(visible[i] ?? '', transcriptWidth);
    if (state.showContext) {
      const ctx = (state.contextLines[i] ?? '').slice(0, Math.max(0, contextWidth));
      line += '│' + padEndVisible(ctx, contextWidth);
    }
    frame.push(line.slice(0, width));
  }

  frame.push(...menuLines.map((l) => l.slice(0, width)));
  frame.push('+' + '-'.repeat(Math.max(0, width - 2)) + '+');
  const before = state.input.slice(0, state.cursor);
  const at = state.input.slice(state.cursor, state.cursor + 1) || ' ';
  const after = state.input.slice(state.cursor + 1);
  frame.push(`> ${before}${c.rev}${at}${c.reset}${after}`.slice(0, width));
  frame.push(help.slice(0, width));
  return frame.join('\r\n');
}
