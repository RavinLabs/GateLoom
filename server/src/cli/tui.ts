import readline from 'node:readline';
import type { ScanRun } from '../types.js';

const ESC = '[';
const ENTER_ALT = `${ESC}?1049h`;
const LEAVE_ALT = `${ESC}?1049l`;
const HIDE_CURSOR = `${ESC}?25l`;
const SHOW_CURSOR = `${ESC}?25h`;
const CLEAR = `${ESC}2J${ESC}H`;

function frame(run: ScanRun, selected: number, showDetail: boolean): string {
  const out: string[] = [];
  out.push(` GateLoom TUI — scan ${run.id} (${run.sourceRef})`);
  out.push(` ${run.findings.length} findings · ${run.chains.length} cross-file chains · audit ${run.auditChainValid ? 'VALID' : 'BROKEN'}`);
  out.push(' ' + '-'.repeat(70));
  run.findings.forEach((f, i) => {
    const cursor = i === selected ? '>' : ' ';
    out.push(`${cursor} [${f.severity}] ${f.ruleId} ${f.filePath}:${f.line} (${f.status})`);
    out.push(`    ${f.title}`);
  });
  if (run.findings.length === 0) out.push('  (no findings)');
  const sel = run.findings[selected];
  if (showDetail && sel) {
    out.push(' ' + '-'.repeat(70));
    out.push(` ${sel.ruleId} — ${sel.title}`);
    out.push(` ${sel.filePath}:${sel.line}`);
    out.push(` ${sel.description}`);
    out.push(` Fix: ${sel.remediationHint}`);
  }
  out.push('');
  out.push('  up/down or j/k: move · enter: details · q / ctrl+c: quit');
  return out.join('\r\n');
}

/**
 * Minimal full-screen terminal UI (works in Windows Terminal/cmd and Linux/bash;
 * requires an interactive TTY). Arrow keys + j/k navigate findings, enter toggles
 * the detail pane, q or Ctrl+C exits and restores the terminal.
 */
export async function runTui(run: ScanRun): Promise<void> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error(
      'TUI requires an interactive terminal. Run without --tui, or open a real terminal window (Windows Terminal / cmd / bash).'
    );
  }

  let selected = 0;
  let showDetail = false;
  const input = process.stdin;
  const output = process.stdout;

  const restore = () => {
    if (input.isTTY) input.setRawMode(false);
    output.write(SHOW_CURSOR + LEAVE_ALT);
  };

  output.write(ENTER_ALT + HIDE_CURSOR + CLEAR + frame(run, selected, showDetail));
  input.setRawMode(true);
  input.resume();
  readline.emitKeypressEvents(input);

  await new Promise<void>((resolve) => {
    const onData = (key: { name?: string; ctrl?: boolean; sequence?: string }) => {
      const name = key.name ?? '';
      if ((key.ctrl && name === 'c') || name === 'q' || name === 'escape') {
        cleanup();
        resolve();
        return;
      }
      if (name === 'up' || name === 'k') selected = Math.max(0, selected - 1);
      else if (name === 'down' || name === 'j')
        selected = Math.min(Math.max(0, run.findings.length - 1), selected + 1);
      else if (name === 'return' || name === 'enter') showDetail = !showDetail;
      else return;
      output.write(CLEAR + frame(run, selected, showDetail));
    };
    const cleanup = () => {
      input.off('keypress', onData);
      restore();
    };
    input.on('keypress', onData);
  });
}
