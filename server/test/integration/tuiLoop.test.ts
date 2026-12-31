import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PassThrough } from 'node:stream';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { runChatTui } from '../../src/cli/tui/tui.js';
import type { RunStore } from '../../src/core/store.js';

function fakeStore(): RunStore {
  return {
    list: () => [],
    get: () => undefined,
    save: () => {},
    remove: () => false,
    clear: () => 0,
  } as unknown as RunStore;
}

async function waitFor(predicate: () => boolean, timeoutMs = 8000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('timed out waiting for TUI output');
}

test('TUI loop in-process: renders, answers doctor via composer engine, persists session, exits on Ctrl+C', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-tui-loop-'));
  const input = new PassThrough() as unknown as NodeJS.ReadStream;
  const output = new PassThrough() as unknown as NodeJS.WriteStream;
  let captured = '';
  output.on('data', (chunk: Buffer) => {
    captured += chunk.toString();
  });
  Object.assign(input, { isTTY: true, setRawMode: () => {} });
  Object.assign(output, { isTTY: true, columns: 100, rows: 30 });

  const done = runChatTui({ store: fakeStore(), homeDir: home, stdin: input, stdout: output });
  try {
    await waitFor(() => captured.includes('GateLoom TUI'));
    input.write('doctor\r');
    await waitFor(() => /Node v\d/.test(captured)); // doctor reply body, not header text
    input.write('\x03');
    await new Promise((r) => setTimeout(r, 300));
    input.write('\x03'); // second press quits if the first landed while busy (cancel path)
    await Promise.race([
      done,
      new Promise((_resolve, reject) => setTimeout(() => reject(new Error('TUI did not exit on Ctrl+C')), 5000)),
    ]);

    const sessionFile = path.join(home, '.gateloom', 'tui-session.json');
    assert.ok(fs.existsSync(sessionFile), 'session persisted to disk');
    const saved = JSON.parse(fs.readFileSync(sessionFile, 'utf8')) as { messages: Array<{ text: string }> };
    assert.ok(saved.messages.some((m) => m.text === 'doctor'));
    assert.ok(saved.messages.some((m) => /deterministic/i.test(m.text)));
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});
