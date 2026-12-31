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

async function waitFor(predicate: () => boolean, timeoutMs = 10000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('timed out waiting for TUI output');
}

const DOWN = '\x1b[B';
const ESC = '\x1b';

test('TUI keys: slash menu select, settings overlay effort cycle, tab effort, Ctrl+O context, Ctrl+P picker, send, quit', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-tui-keys-'));
  const input = new PassThrough() as unknown as NodeJS.ReadStream;
  const output = new PassThrough() as unknown as NodeJS.WriteStream;
  let captured = '';
  output.on('data', (chunk: Buffer) => {
    captured += chunk.toString();
  });
  Object.assign(input, { isTTY: true, setRawMode: () => {} });
  Object.assign(output, { isTTY: true, columns: 110, rows: 32 });

  const done = runChatTui({ store: fakeStore(), homeDir: home, stdin: input, stdout: output });
  const step = async (bytes: string, settleMs = 350) => {
    input.write(bytes);
    await new Promise((r) => setTimeout(r, settleMs));
  };

  try {
    await waitFor(() => captured.includes('GateLoom'));
    // Slash menu appears and Enter inserts the highlighted command (/scan is first; Down selects /explain)
    await step('/');
    await waitFor(() => captured.includes('Commands'));
    await step(DOWN);
    await step('\r');
    assert.ok(captured.includes('/explain'), 'slash selection inserted /explain into input');

    // Clear the input with backspaces, then open settings (Ctrl+, = \x1c)
    for (let i = 0; i < 9; i++) await step('\x7f', 60);
    await step('\x1c');
    await waitFor(() => captured.includes('Base URL'));
    // Navigate to Effort field (index 5) and cycle it with Enter
    for (let i = 0; i < 5; i++) await step(DOWN, 120);
    await step('\r');
    await step(ESC);
    // Tab cycles effort further (high -> xhigh)
    await step('\t');
    // Ctrl+O toggles the context pane off and on
    await step('\x0f');
    await step('\x0f');
    // Ctrl+P opens the model picker (discovery may be empty offline; menu still renders)
    await step('\x10', 600);
    await step(ESC);

    input.write('doctor\r');
    await waitFor(() => /deterministic/i.test(captured));
    input.write('\x03');
    await Promise.race([
      done,
      new Promise((_r, reject) => setTimeout(() => reject(new Error('TUI did not exit')), 6000)),
    ]);

    const saved = JSON.parse(
      fs.readFileSync(path.join(home, '.gateloom', 'tui-session.json'), 'utf8')
    ) as { messages: Array<{ text: string }> };
    assert.ok(
      saved.messages.some((m) => /active scan|deterministic|doctor/i.test(m.text)),
      `saved messages: ${JSON.stringify(saved.messages)}`
    );
    const settings = JSON.parse(
      fs.readFileSync(path.join(home, '.gateloom', 'settings.json'), 'utf8')
    ) as { effort: string };
    assert.ok(['high', 'xhigh', 'max'].includes(settings.effort), `effort cycled, got ${settings.effort}`);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('TUI keys: settings text edit saves model to settings.json', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-tui-keys2-'));
  const input = new PassThrough() as unknown as NodeJS.ReadStream;
  const output = new PassThrough() as unknown as NodeJS.WriteStream;
  let captured = '';
  output.on('data', (chunk: Buffer) => {
    captured += chunk.toString();
  });
  Object.assign(input, { isTTY: true, setRawMode: () => {} });
  Object.assign(output, { isTTY: true, columns: 110, rows: 32 });

  const done = runChatTui({ store: fakeStore(), homeDir: home, stdin: input, stdout: output });
  const step = async (bytes: string, settleMs = 300) => {
    input.write(bytes);
    await new Promise((r) => setTimeout(r, settleMs));
  };
  try {
    await waitFor(() => captured.includes('GateLoom'));
    await step(DOWN, 400); // wake-up key: first bytes can be swallowed during startup
    for (let attempt = 0; attempt < 6 && !captured.includes('Base URL'); attempt++) {
      await step('\x1c', 500);
    }
    assert.ok(captured.includes('Base URL'), 'settings overlay opened');
    await step(DOWN);
    await step(DOWN);
    await step('\r');
    for (let i = 0; i < 11; i++) await step('\x7f', 40); // clear prefilled 'gpt-4o-mini'
    for (const ch of 'gpt-5') await step(ch, 40);
    await step('\r');
    await step(ESC);
    await step('', 500);
    input.write('\x03');
    await Promise.race([
      done,
      new Promise((_r, reject) => setTimeout(() => reject(new Error('TUI did not exit')), 6000)),
    ]);
    const settings = JSON.parse(
      fs.readFileSync(path.join(home, '.gateloom', 'settings.json'), 'utf8')
    ) as { model: string };
    assert.equal(settings.model, 'gpt-5');
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('TUI keys: /models opens the model picker after a doctor round', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-tui-keys3-'));
  const input = new PassThrough() as unknown as NodeJS.ReadStream;
  const output = new PassThrough() as unknown as NodeJS.WriteStream;
  let captured = '';
  output.on('data', (chunk: Buffer) => {
    captured += chunk.toString();
  });
  Object.assign(input, { isTTY: true, setRawMode: () => {} });
  Object.assign(output, { isTTY: true, columns: 110, rows: 32 });

  const done = runChatTui({ store: fakeStore(), homeDir: home, stdin: input, stdout: output });
  const step = async (bytes: string, settleMs = 300) => {
    input.write(bytes);
    await new Promise((r) => setTimeout(r, settleMs));
  };
  try {
    await waitFor(() => captured.includes('GateLoom'));
    input.write('doctor\r');
    await waitFor(() => /deterministic/i.test(captured));
    input.write('/models\r');
    await step(' ', 400); // space closes the slash menu after completion
    await step('\r', 500); // Enter submits /models -> picker opens
    await waitFor(() => /Models|Providers|discovering/i.test(captured));
    await step(ESC);
    await step('', 600);
    input.write('\x03');
    await Promise.race([
      done,
      new Promise((_r, reject) => setTimeout(() => reject(new Error('TUI did not exit')), 6000)),
    ]);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});
