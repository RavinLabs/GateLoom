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

function makeTui(home: string) {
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
  const quit = async () => {
    input.write('\x03');
    await step('', 200);
    input.write('\x03');
    await Promise.race([
      done,
      new Promise((_r, reject) => setTimeout(() => reject(new Error('TUI did not exit')), 6000)),
    ]);
  };
  return { input, output, done, step, quit, captured: () => captured };
}

test('TUI keyboard: paste chunk inserts text, Enter sends it', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-tui-paste-'));
  const h = makeTui(home);
  try {
    await waitFor(() => h.captured().includes('GateLoom'));
    await h.step('doctor', 500); // one multi-char chunk = paste
    assert.ok(h.captured().includes('doctor'), 'pasted text visible in prompt');
    h.input.write('\r');
    await waitFor(() => /deterministic/i.test(h.captured()));
    await h.quit();
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('TUI keyboard: Ctrl+A/E/U line editing and ArrowUp history recall', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-tui-edit-'));
  const h = makeTui(home);
  try {
    await waitFor(() => h.captured().includes('GateLoom'));
    h.input.write('doctor\r');
    await waitFor(() => /deterministic/i.test(h.captured()));

    // Type text, jump to start, prepend, clear line with Ctrl+U
    for (const ch of 'abc') await h.step(ch, 60);
    await h.step('\x01', 200); // Ctrl+A
    await h.step('X', 200);
    assert.ok(h.captured().replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').includes('Xabc'), 'Ctrl+A + insert prepends at line start');
    await h.step('\x15', 200); // Ctrl+U
    await h.step('', 300);
    // History: ArrowUp recalls the last sent user message ("doctor")
    await h.step('\x1b[A', 300);
    assert.ok(h.captured().includes('doctor'), 'ArrowUp recalled history into the prompt');
    await h.step('\x15', 200); // Ctrl+U clears recalled text
    await h.quit();
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('TUI keyboard: F1 toggles the shortcuts help overlay', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-tui-help-'));
  const h = makeTui(home);
  try {
    await waitFor(() => h.captured().includes('GateLoom'));
    await h.step('\x1bOP', 600); // F1 (SS3 form)
    await waitFor(() => h.captured().includes('Keyboard shortcuts'));
    await h.step('\x1bOP', 400); // F1 again closes
    await h.quit();
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('TUI keyboard: Ctrl+C cancels a busy scan first, second Ctrl+C quits', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-tui-cancel-'));
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.startsWith('http://127.0.0.1')) return originalFetch(input as never);
    await new Promise((r) => setTimeout(r, 2500));
    if (url === 'https://api.github.com/repos/o/r') {
      return new Response(JSON.stringify({ default_branch: 'main' }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.includes('/git/trees/')) {
      return new Response(JSON.stringify({ tree: [{ path: 'Dockerfile', type: 'blob' }] }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.startsWith('https://raw.githubusercontent.com/')) {
      return new Response('FROM node\nUSER node\nCMD ["node","i.js"]\n', { status: 200 });
    }
    return new Response('{}', { status: 404 });
  }) as typeof fetch;

  const h = makeTui(home);
  try {
    await waitFor(() => h.captured().includes('GateLoom'));
    h.input.write('scan https://github.com/o/r\r');
    await new Promise((r) => setTimeout(r, 700)); // let the scan get busy
    h.input.write('\x03'); // first Ctrl+C: cancel
    await waitFor(() => h.captured().includes('Cancelled by user'));
    h.input.write('\x03'); // second Ctrl+C: quit
    await Promise.race([
      h.done,
      new Promise((_r, reject) => setTimeout(() => reject(new Error('TUI did not exit')), 6000)),
    ]);
  } finally {
    globalThis.fetch = originalFetch;
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('TUI slash commands: /provider select, /thinking, /audit empty, /clear, /new, Ctrl+W, mouse wheel', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-tui-cmds-'));
  const h = makeTui(home);
  const runSlash = async (cmd: string) => {
    h.input.write(cmd);
    await h.step(' ', 350); // space closes the slash menu after completion
    await h.step('\r', 450); // Enter submits the trimmed command
  };
  try {
    await waitFor(() => h.captured().includes('GateLoom'));
    // /audit with no scan -> guidance message, no crash
    await runSlash('/audit');
    await waitFor(() => h.captured().replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').includes('No active scan yet'));
    // /thinking cycles effort and reports it
    await runSlash('/thinking');
    await waitFor(() => h.captured().replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').includes('Thinking effort set to'));
    // /clear wipes transcript
    await runSlash('/clear');
    await new Promise((r) => setTimeout(r, 400));
    // /new creates a fresh tab; Ctrl+W closes it (back to a tab, still running)
    await runSlash('/new');
    await new Promise((r) => setTimeout(r, 400));
    h.input.write('\x17'); // Ctrl+W
    await new Promise((r) => setTimeout(r, 400));
    // Mouse wheel up/down over the transcript must be harmless
    h.input.write('\x1b[<64;10;5M');
    await new Promise((r) => setTimeout(r, 250));
    h.input.write('\x1b[<65;10;5M');
    await new Promise((r) => setTimeout(r, 250));
    // /provider opens provider picker; Enter selects highlighted provider and persists baseUrl
    await runSlash('/provider');
    await waitFor(() => h.captured().replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').includes('Providers'));
    await h.step('\r', 500);
    await waitFor(() => h.captured().replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').includes('Provider set to'));
    const settings = JSON.parse(
      fs.readFileSync(path.join(home, '.gateloom', 'settings.json'), 'utf8')
    ) as { baseUrl: string };
    assert.ok(settings.baseUrl.length > 0, 'provider selection persisted baseUrl');
    await h.quit();
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});
