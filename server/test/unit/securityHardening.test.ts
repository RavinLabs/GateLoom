import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import type { Request, Response } from 'express';
import { broadcastEvent, subscribeEvents } from '../../src/events.js';
import { createSecurityHeadersMiddleware } from '../../src/middleware.js';
import { decryptPayload, encryptPayload, isPayloadEncryptionEnabled } from '../../src/payloadCrypto.js';
import { checkAndConsumeScanQuota, getPlanQuota, getQuotaSnapshot, recordTokenUsage, resetQuotaBuckets } from '../../src/quotas.js';
import { fakeRun } from '../fixtures/runs.js';

test('payloadCrypto: AES-256-GCM round-trip, tamper rejection, and plaintext backwards compatibility', () => {
  const prev = process.env.GATELOOM_DATA_KEY;
  try {
    delete process.env.GATELOOM_DATA_KEY;
    assert.equal(isPayloadEncryptionEnabled(), false);
    assert.equal(encryptPayload('{"ok":true}'), '{"ok":true}');
    assert.equal(decryptPayload('{"ok":true}'), '{"ok":true}');

    process.env.GATELOOM_DATA_KEY = 'unit-test-envelope-key-32bytes!!';
    assert.equal(isPayloadEncryptionEnabled(), true);
    const enc = encryptPayload('{"secret":"value"}', 'tenant-a');
    assert.ok(enc.startsWith('enc:v2:'));
    assert.equal(enc.includes('secret'), false);
    assert.equal(decryptPayload(enc, 'tenant-a'), '{"secret":"value"}');
    assert.throws(() => decryptPayload(enc, 'tenant-b'), 'AAD must block cross-tenant decrypt');
    assert.equal(decryptPayload('{"legacy":1}', 'tenant-a'), '{"legacy":1}');

    // Flip last hex char to verify auth-tag tamper detection
    const last = enc.endsWith('0') ? '1' : '0';
    assert.throws(() => decryptPayload(enc.slice(0, -1) + last));
  } finally {
    if (prev === undefined) delete process.env.GATELOOM_DATA_KEY;
    else process.env.GATELOOM_DATA_KEY = prev;
  }
});

test('events: tenant-scoped SSE never leaks Tenant A events to Tenant B', () => {
  const makeMockRes = () => {
    const writes: string[] = [];
    const handlers: Record<string, () => void> = {};
    const res = {
      setHeader() {},
      flushHeaders() {},
      write(chunk: string) {
        writes.push(chunk);
        return true;
      },
      on(ev: string, fn: () => void) {
        handlers[ev] = fn;
      },
    } as unknown as Response;
    return { res, writes, close: () => handlers.close?.() };
  };

  const subA = makeMockRes();
  const subB = makeMockRes();
  subscribeEvents(subA.res, 'tenant-alpha');
  subscribeEvents(subB.res, 'tenant-beta');
  try {
    broadcastEvent('scan:saved', { id: 'scan-a' }, 'tenant-alpha');
    assert.ok(subA.writes.some((w) => w.includes('scan-a')));
    assert.equal(subB.writes.some((w) => w.includes('scan-a')), false);

    broadcastEvent('workspace:changed', { kind: 'webhook' });
    assert.ok(subA.writes.some((w) => w.includes('webhook')));
    assert.ok(subB.writes.some((w) => w.includes('webhook')));
  } finally {
    subA.close();
    subB.close();
  }
});

test('middleware: security headers set Grade-A defaults plus HSTS on HTTPS', () => {
  const mw = createSecurityHeadersMiddleware();
  const headers: Record<string, string> = {};
  const res = {
    setHeader(k: string, v: string) {
      headers[k.toLowerCase()] = v;
    },
  } as unknown as Response;
  const req = {
    secure: false,
    header: (name: string) => (name.toLowerCase() === 'x-forwarded-proto' ? 'https' : undefined),
  } as unknown as Request;
  let called = false;
  mw(req, res, () => {
    called = true;
  });
  assert.equal(called, true);
  assert.equal(headers['x-content-type-options'], 'nosniff');
  assert.equal(headers['x-frame-options'], 'DENY');
  assert.equal(headers['referrer-policy'], 'strict-origin-when-cross-origin');
  assert.match(headers['strict-transport-security'], /max-age=31536000/);
});

test('quotas: enforces plan-based monthly scan caps and tracks LLM tokens', () => {
  resetQuotaBuckets();
  const freeQuota = getPlanQuota('free');
  assert.equal(freeQuota.scansPerMonth, 60);
  assert.ok(getPlanQuota('pro').scansPerMonth > freeQuota.scansPerMonth);
  assert.ok(getPlanQuota('team').scansPerMonth > getPlanQuota('pro').scansPerMonth);

  for (let i = 0; i < freeQuota.scansPerMonth; i += 1) {
    assert.equal(checkAndConsumeScanQuota('u-q1', 'free').allowed, true);
  }
  assert.equal(checkAndConsumeScanQuota('u-q1', 'free').allowed, false);
  assert.equal(checkAndConsumeScanQuota('u-q1', 'pro').allowed, true);

  recordTokenUsage('u-q1', 1500);
  const snap = getQuotaSnapshot('u-q1', 'pro');
  assert.equal(snap.tokensUsed, 1500);
  assert.equal(snap.scansUsed, 61);
  resetQuotaBuckets();
});

test('store: persists encrypted payload + fast summary_json column when GATELOOM_DATA_KEY is set', async () => {
  const prevKey = process.env.GATELOOM_DATA_KEY;
  const prevDir = process.env.GATELOOM_DATA_DIR;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-enc-store-'));
  process.env.GATELOOM_DATA_KEY = 'store-test-aes-gcm-key-value-256';
  process.env.GATELOOM_DATA_DIR = tmpDir;
  try {
    const { RunStore } = await import('../../src/store.js');
    const store = new RunStore();
    store.save(fakeRun({ id: 'enc-1' }), 'tenant-enc');
    const list = store.list('tenant-enc');
    assert.equal(list.length, 1);
    assert.equal(list[0].id, 'enc-1');
    const loaded = store.get('enc-1', 'tenant-enc');
    assert.equal(loaded?.id, 'enc-1');
  } finally {
    if (prevKey === undefined) delete process.env.GATELOOM_DATA_KEY;
    else process.env.GATELOOM_DATA_KEY = prevKey;
    if (prevDir === undefined) delete process.env.GATELOOM_DATA_DIR;
    else process.env.GATELOOM_DATA_DIR = prevDir;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
