import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  backspace,
  clearLine,
  deleteForward,
  deleteWordBack,
  insertAtCursor,
  killToEnd,
  sanitizePaste,
  wordJumpLeft,
  wordJumpRight,
} from '../../src/cli/tui/lineEdit.js';

test('insert/backspace/delete operate at cursor in code points', () => {
  assert.deepEqual(insertAtCursor('ac', 1, 'b'), { input: 'abc', cursor: 2 });
  assert.deepEqual(backspace('abc', 2), { input: 'ac', cursor: 1 });
  assert.deepEqual(backspace('abc', 0), { input: 'abc', cursor: 0 });
  assert.deepEqual(deleteForward('abc', 1), { input: 'ac', cursor: 1 });
  assert.deepEqual(deleteForward('abc', 3), { input: 'abc', cursor: 3 });
});

test('surrogate pairs are never split', () => {
  const withEmoji = insertAtCursor('a😀b', 2, 'X');
  assert.equal(withEmoji.input, 'a😀Xb');
  assert.equal(withEmoji.cursor, 3);
  assert.deepEqual(backspace('a😀b', 3), { input: 'a😀', cursor: 2 });
});

test('word operations: deleteWordBack, jumps, killToEnd, clearLine', () => {
  assert.deepEqual(deleteWordBack('hello world', 11), { input: 'hello ', cursor: 6 });
  assert.deepEqual(deleteWordBack('hello   ', 8), { input: '', cursor: 0 });
  assert.equal(wordJumpLeft('hello world', 11), 6);
  assert.equal(wordJumpLeft('hello world', 6), 0);
  assert.equal(wordJumpRight('hello world', 0), 5);
  assert.equal(wordJumpRight('hello world', 5), 11);
  assert.deepEqual(killToEnd('abcdef', 3), { input: 'abc', cursor: 3 });
  assert.deepEqual(clearLine(), { input: '', cursor: 0 });
});

test('sanitizePaste flattens newlines, strips escapes and control chars', () => {
  assert.equal(sanitizePaste('scan\r\nthis\tpath'), 'scan this path');
  assert.equal(sanitizePaste('a\x1b[31mred\x1b[0m'), 'ared');
  assert.equal(sanitizePaste('x\x07y\x01z'), 'xyz');
  assert.equal(sanitizePaste('plain text'), 'plain text');
});

test('cursor clamping never goes out of bounds', () => {
  assert.deepEqual(insertAtCursor('ab', 99, 'c'), { input: 'abc', cursor: 3 });
  assert.deepEqual(backspace('ab', 99), { input: 'a', cursor: 1 });
});
