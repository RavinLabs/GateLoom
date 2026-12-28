/**
 * Pure line-editing operations for the TUI prompt.
 * Cursor positions and offsets are in Unicode code points (not UTF-16 units),
 * so surrogate pairs and wide characters are never split.
 */

export interface LineEditResult {
  input: string;
  cursor: number;
}

function toChars(input: string): string[] {
  return [...input];
}

function clampCursor(input: string, cursor: number): number {
  return Math.max(0, Math.min(cursor, toChars(input).length));
}

export function insertAtCursor(input: string, cursor: number, text: string): LineEditResult {
  const chars = toChars(input);
  const at = clampCursor(input, cursor);
  const insert = toChars(text);
  chars.splice(at, 0, ...insert);
  return { input: chars.join(''), cursor: at + insert.length };
}

export function backspace(input: string, cursor: number): LineEditResult {
  const chars = toChars(input);
  const at = clampCursor(input, cursor);
  if (at === 0) return { input, cursor: at };
  chars.splice(at - 1, 1);
  return { input: chars.join(''), cursor: at - 1 };
}

export function deleteForward(input: string, cursor: number): LineEditResult {
  const chars = toChars(input);
  const at = clampCursor(input, cursor);
  if (at >= chars.length) return { input, cursor: at };
  chars.splice(at, 1);
  return { input: chars.join(''), cursor: at };
}

export function deleteWordBack(input: string, cursor: number): LineEditResult {
  const chars = toChars(input);
  let at = clampCursor(input, cursor);
  while (at > 0 && chars[at - 1] === ' ') at--;
  while (at > 0 && chars[at - 1] !== ' ') at--;
  chars.splice(at, cursor - at);
  return { input: chars.join(''), cursor: at };
}

export function killToEnd(input: string, cursor: number): LineEditResult {
  const chars = toChars(input);
  const at = clampCursor(input, cursor);
  return { input: chars.slice(0, at).join(''), cursor: at };
}

export function clearLine(): LineEditResult {
  return { input: '', cursor: 0 };
}

export function wordJumpLeft(input: string, cursor: number): number {
  const chars = toChars(input);
  let at = clampCursor(input, cursor);
  while (at > 0 && chars[at - 1] === ' ') at--;
  while (at > 0 && chars[at - 1] !== ' ') at--;
  return at;
}

export function wordJumpRight(input: string, cursor: number): number {
  const chars = toChars(input);
  let at = clampCursor(input, cursor);
  while (at < chars.length && chars[at] === ' ') at++;
  while (at < chars.length && chars[at] !== ' ') at++;
  return at;
}

/** Sanitizes pasted text for the single-line prompt: strips escapes/controls, flattens newlines. */
export function sanitizePaste(text: string): string {
  return text
    .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')
    .replace(/\x1b\][^\x07]*\x07/g, '')
    .replace(/\r\n|\r|\n/g, ' ')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
    .replace(/\t/g, ' ');
}
