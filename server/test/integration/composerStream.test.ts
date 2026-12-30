import assert from 'node:assert/strict';
import http from 'node:http';
import { test } from 'node:test';
import { app } from '../../src/app.js';
import { requestPermission } from '../../src/composer/permissions.js';

async function withServer(fn: (baseUrl: string) => Promise<void>) {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  try {
    await fn(`http://127.0.0.1:${addr.port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('POST /api/composer/stream rejects empty message and streams fallback SSE events', async () => {
  await withServer(async (baseUrl) => {
    const empty = await fetch(`${baseUrl}/api/composer/stream`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: '   ' }),
    });
    assert.equal(empty.status, 400);

    const res = await fetch(`${baseUrl}/api/composer/stream`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'doctor' }),
    });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') ?? '', /text\/event-stream/);
    const body = await res.text();
    assert.match(body, /event: text\n/);
    assert.match(body, /event: done\n/);
    assert.match(body, /Node /);
  });
});

test('POST /api/composer/permission validates payload, returns 404 for unknown id, and resolves live prompt', async () => {
  await withServer(async (baseUrl) => {
    const bad = await fetch(`${baseUrl}/api/composer/permission`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: '', decision: 'maybe' }),
    });
    assert.equal(bad.status, 400);

    const missing = await fetch(`${baseUrl}/api/composer/permission`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: 'perm-missing', decision: 'allow' }),
    });
    assert.equal(missing.status, 404);

    let promptId = '';
    const wait = requestPermission({
      sessionId: 'http-test',
      tool: 'workspace_run_command',
      toolArgs: { command: 'echo ok' },
      approvalMode: 'ask',
      onRequest: (ev) => {
        promptId = ev.id;
      },
    });
    const ok = await fetch(`${baseUrl}/api/composer/permission`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: promptId, decision: 'allow' }),
    });
    assert.equal(ok.status, 200);
    assert.equal(await wait, 'allow');
  });
});
