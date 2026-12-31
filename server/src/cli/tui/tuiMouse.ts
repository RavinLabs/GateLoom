import { getCliVersion } from './tuiRender.js';

export interface ParsedMouseEvent {
  btn: number;
  col: number;
  row: number;
  press: boolean;
}

/** Parses SGR mouse escape sequences (`\x1b[<btn;col;rowM|m`). */
export function parseSgrMouseEvents(chunk: string): ParsedMouseEvent[] {
  const out: ParsedMouseEvent[] = [];
  if (!chunk.includes('\x1b[<')) return out;
  const re = /\x1b\[<(\d+);(\d+);(\d+)([Mm])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(chunk)) !== null) {
    out.push({
      btn: Number(m[1]),
      col: Number(m[2]),
      row: Number(m[3]),
      press: m[4] === 'M',
    });
  }
  return out;
}

export interface TabBarHitCtx {
  col: number;
  tabTitles: string[];
}

export type TabBarHit =
  | { kind: 'tab'; index: number }
  | { kind: 'tab_close'; index: number }
  | { kind: 'new_tab' }
  | null;

/** Computes which tab, tab `×` close button, or `+` button was clicked on row 1. */
export function hitTestTabBar({ col, tabTitles }: TabBarHitCtx): TabBarHit {
  // Mirrors renderTabBar: " ◆ GateLoom TUI │ 1: Title × │ ... │ + "
  let x = ' ◆ GateLoom TUI '.length + 2; // 1-indexed start of tab 1
  for (let i = 0; i < tabTitles.length; i++) {
    const short = (tabTitles[i] || 'New session').slice(0, 18);
    const labelLen = ` ${i + 1}: ${short} × `.length;
    const closeStart = x + labelLen - 3; // covers " × " cleanly
    if (col >= closeStart && col < x + labelLen) {
      return { kind: 'tab_close', index: i };
    }
    if (col >= x && col < closeStart) {
      return { kind: 'tab', index: i };
    }
    x += labelLen + 1;
  }
  // Generous hit box for " + " button (includes border edge)
  if (col >= x - 1 && col <= x + 4) {
    return { kind: 'new_tab' };
  }
  return null;
}

export type StatusBarAction = 'settings' | 'context' | 'quit' | null;

/** Computes clickable actions on the bottom status bar (`row === height`). */
export function hitTestStatusBar(col: number, width: number): StatusBarAction {
  const right = `ctrl+, settings  ctrl+o context  ctrl+c quit  ${getCliVersion()} `;
  const start = width - right.length + 1;
  if (col < start) return null;
  const rel = col - start;
  const sIdx = right.indexOf('ctrl+, settings');
  const cIdx = right.indexOf('ctrl+o context');
  const qIdx = right.indexOf('ctrl+c quit');
  if (rel >= sIdx && rel < sIdx + 'ctrl+, settings'.length) return 'settings';
  if (rel >= cIdx && rel < cIdx + 'ctrl+o context'.length) return 'context';
  if (rel >= qIdx && rel < qIdx + 'ctrl+c quit'.length) return 'quit';
  return null;
}

/** Computes clickable meta actions on the prompt card bottom row. */
export function hitTestPromptMeta(col: number, cardStartCol: number, cardWidth: number): 'effort' | 'models' | null {
  const innerW = Math.max(20, cardWidth - 4);
  const rel = col - (cardStartCol + 1); // after ┃
  if (rel < 0 || rel >= innerW) return null;
  const effortLabel = 'tab effort';
  const modelsLabel = 'ctrl+p models';
  const modelsStart = innerW - modelsLabel.length - 1;
  const effortStart = modelsStart - 2 - effortLabel.length;
  if (rel >= effortStart && rel < effortStart + effortLabel.length) return 'effort';
  if (rel >= modelsStart && rel < modelsStart + modelsLabel.length) return 'models';
  return null;
}
