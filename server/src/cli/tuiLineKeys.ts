import type readline from 'node:readline';
import {
  backspace as lineBackspace,
  clearLine,
  deleteForward,
  deleteWordBack,
  insertAtCursor,
  killToEnd,
  sanitizePaste,
  wordJumpLeft,
  wordJumpRight,
} from './lineEdit.js';

export interface LineEditState {
  input: string;
  cursor: number;
  resetMenu: boolean;
}

/** Pure handler for readline line-editing, cursor movement, and bracketed paste keys. */
export function handleLineEditKey(
  input: string,
  cursor: number,
  str: string | undefined,
  key: readline.Key,
): LineEditState | null {
  if (key.ctrl && key.name === 'a') {
    return { input, cursor: 0, resetMenu: false };
  }
  if (key.ctrl && key.name === 'e') {
    return { input, cursor: [...input].length, resetMenu: false };
  }
  if (key.ctrl && key.name === 'u') {
    const cleared = clearLine();
    return { input: cleared.input, cursor: cleared.cursor, resetMenu: true };
  }
  if (key.ctrl && key.name === 'k') {
    const killed = killToEnd(input, cursor);
    return { input: killed.input, cursor: killed.cursor, resetMenu: true };
  }
  if (key.ctrl && key.name === 'left') {
    return { input, cursor: wordJumpLeft(input, cursor), resetMenu: false };
  }
  if (key.ctrl && key.name === 'right') {
    return { input, cursor: wordJumpRight(input, cursor), resetMenu: false };
  }
  if (key.meta && key.name === 'backspace') {
    const deleted = deleteWordBack(input, cursor);
    return { input: deleted.input, cursor: deleted.cursor, resetMenu: true };
  }
  if (key.name === 'backspace') {
    const edited = lineBackspace(input, cursor);
    return { input: edited.input, cursor: edited.cursor, resetMenu: true };
  }
  if (key.name === 'delete') {
    const edited = deleteForward(input, cursor);
    return { input: edited.input, cursor: edited.cursor, resetMenu: true };
  }
  if (key.name === 'left') {
    return { input, cursor: Math.max(0, cursor - 1), resetMenu: false };
  }
  if (key.name === 'right') {
    return { input, cursor: Math.min([...input].length, cursor + 1), resetMenu: false };
  }
  if (key.name === 'home') {
    return { input, cursor: 0, resetMenu: false };
  }
  if (key.name === 'end') {
    return { input, cursor: [...input].length, resetMenu: false };
  }
  if (str && str.length > 1 && !key.ctrl && !key.meta && !key.name) {
    const clean = sanitizePaste(str);
    if (!clean) return { input, cursor, resetMenu: false };
    const inserted = insertAtCursor(input, cursor, clean);
    return { input: inserted.input, cursor: inserted.cursor, resetMenu: true };
  }
  return null;
}

/** Pure helper applying slash-command, @-mention, or literal text insertion. */
export function applyMenuInsert(input: string, cursor: number, text: string): { input: string; cursor: number } {
  if (input.startsWith('/') && text.startsWith('/')) {
    return { input: text, cursor: [...text].length };
  }
  if (/@[\w./-]*$/.test(input)) {
    const next = input.replace(/@([\w./-]*)$/, `@${text} `);
    return { input: next, cursor: [...next].length };
  }
  return insertAtCursor(input, cursor, text);
}

/** Pure helper stepping through user prompt history with up/down arrows. */
export function stepPromptHistory(
  entries: string[],
  histIdx: number,
  histStash: string,
  input: string,
  direction: 'up' | 'down',
): { histIdx: number; histStash: string; input: string; cursor: number } {
  if (entries.length === 0) {
    return { histIdx, histStash, input, cursor: [...input].length };
  }
  let nextStash = histStash;
  let nextIdx = histIdx;
  let nextInput = input;
  if (nextIdx < 0) nextStash = input;
  if (direction === 'up') {
    nextIdx = nextIdx < 0 ? entries.length - 1 : Math.max(0, nextIdx - 1);
    nextInput = entries[nextIdx];
  } else if (nextIdx >= 0) {
    nextIdx += 1;
    nextInput = nextIdx >= entries.length ? nextStash : entries[nextIdx];
    if (nextIdx >= entries.length) nextIdx = -1;
  }
  return { histIdx: nextIdx, histStash: nextStash, input: nextInput, cursor: [...nextInput].length };
}
