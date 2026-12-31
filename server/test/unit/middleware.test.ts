import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import {
  createOriginGuardMiddleware,
  createRateLimiterMiddleware,
  createRequestIdMiddleware,
  formatRequestLog,
  isAllowedOrigin,
  resolveRequestId,
} from '../../src/core/middleware.js';

function startTestServer(app: express.Express): Promise<{ url: string; close: () => Promise<void> }> {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise<void>((r) => server.close(() => r())),
      });
    });
  });
}

test('isAllowedOrigin permits missing, loopback, and allowlisted origins while rejecting foreign origins', () => {
  assert.equal(isAllowedOrigin(undefined), true);
  assert.equal(isAllowedOrigin('http://localhost:5173'), true);
  assert.equal(isAllowedOrigin('http://127.0.0.1:8787'), true);
  assert.equal(isAllowedOrigin('http://[::1]:3000'), true);
  assert.equal(isAllowedOrigin('https://evil.example.com'), false);
  assert.equal(isAllowedOrigin('https://app.gateloom.dev', new Set(['https://app.gateloom.dev'])), true);
  assert.equal(isAllowedOrigin('not-a-url'), false);
});

test('resolveRequestId preserves valid IDs and generates UUIDs for invalid input', () => {
  assert.equal(resolveRequestId('req-abc.123_z'), 'req-abc.123_z');
  const generated = resolveRequestId('bad id\nwith\nnewlines');
  assert.match(generated, /^[0-9a-f-]{36}$/);
});

test('formatRequestLog emits structured JSON with severity derived from HTTP status', () => {
  const ok = JSON.parse(formatRequestLog({ requestId: 'r1', method: 'GET', path: '/api/scans', status: 200, durationMs: 12, ts: '2026-12-28T00:00:00Z' }));
  assert.equal(ok.level, 'info');
  assert.equal(ok.requestId, 'r1');
  const warn = JSON.parse(formatRequestLog({ requestId: 'r2', method: 'POST', path: '/api/scans', status: 403, durationMs: 2 }));
  assert.equal(warn.level, 'warn');
  const err = JSON.parse(formatRequestLog({ requestId: 'r3', method: 'GET', path: '/api/scans', status: 500, durationMs: 5 }));
  assert.equal(err.level, 'error');
});

test('middleware attaches X-Request-Id, blocks foreign mutating Origin, and enforces rate limits', async () => {
  const testApp = express();
  testApp.use(createRequestIdMiddleware());
  testApp.use(createOriginGuardMiddleware());
  testApp.use(createRateLimiterMiddleware({ limit: 2, windowMs: 10_000 }));
  testApp.get('/api/health', (_req, res) => res.json({ ok: true }));
  testApp.post('/api/test', (_req, res) => res.json({ ok: true }));
  const { url, close } = await startTestServer(testApp);
  try {
    const blocked = await fetch(`${url}/api/test`, {
      method: 'POST',
      headers: { Origin: 'https://evil.example.com', 'X-Request-Id': 'trace-42' },
    });
    assert.equal(blocked.status, 403);
    assert.equal(blocked.headers.get('x-request-id'), 'trace-42');

    const ok1 = await fetch(`${url}/api/test`, { method: 'POST', headers: { Origin: 'http://127.0.0.1:5173' } });
    assert.equal(ok1.status, 200);
    const ok2 = await fetch(`${url}/api/test`, { method: 'POST' });
    assert.equal(ok2.status, 200);
    const limited = await fetch(`${url}/api/test`, { method: 'POST' });
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get('retry-after')) >= 1);

    const health = await fetch(`${url}/api/health`);
    assert.equal(health.status, 200);
  } finally {
    await close();
  }
});
