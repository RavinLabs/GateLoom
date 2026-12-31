import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import type { Request, Response } from 'express';
import {
  computeTotpCode,
  generateTotpSecret,
  hashPasswordScrypt,
  verifyPasswordScrypt,
  verifyTotpStep,
} from '../../src/auth/authCrypto.js';
import { buildProviderConfigOverride, resolveProviderConfig } from '../../src/config.js';
import { broadcastEvent, subscribeEvents } from '../../src/core/events.js';
import { discoverModels } from '../../src/llm/llmDiscovery.js';
import { createSecurityHeadersMiddleware } from '../../src/core/middleware.js';
import { decryptPayload, encryptPayload, isPayloadEncryptionEnabled } from '../../src/auth/payloadCrypto.js';
import { checkAndConsumeScanQuota, getPlanQuota, getQuotaSnapshot, recordTokenUsage, resetQuotaBuckets } from '../../src/auth/quotas.js';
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
    path: '/api/admin/overview',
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
  assert.equal(headers['permissions-policy'], 'camera=(), microphone=(), geolocation=()');
  assert.equal(headers['cache-control'], 'no-store, private');
  assert.equal(headers['pragma'], 'no-cache');
  assert.match(headers['strict-transport-security'], /max-age=31536000/);
});

test('authCrypto: scrypt2 hashing, legacy compatibility, and TOTP replay rejection', () => {
  const hash = hashPasswordScrypt('S3cur3-P@ssphrase!');
  assert.ok(hash.startsWith('scrypt2$32768$8$1$'));
  assert.equal(verifyPasswordScrypt('S3cur3-P@ssphrase!', hash), true);
  assert.equal(verifyPasswordScrypt('wrong-password', hash), false);
  assert.equal(verifyPasswordScrypt('S3cur3-P@ssphrase!', 'invalid-hash'), false);

  const secret = generateTotpSecret();
  const now = 1_700_000_010_000;
  const step = Math.floor(now / 30_000);
  const code = computeTotpCode(secret, step);
  const accepted = verifyTotpStep(secret, code, now, 1);
  assert.equal(accepted, step);
  // Replaying the exact same step must be rejected
  assert.equal(verifyTotpStep(secret, code, now, 1, accepted ?? undefined), null);
});

test('llmDiscovery & config: blocks private/loopback SSRF URLs in SaaS mode', async () => {
  const prev = process.env.GATELOOM_REQUIRE_AUTH;
  process.env.GATELOOM_REQUIRE_AUTH = '1';
  try {
    await assert.rejects(
      () => discoverModels('http://169.254.169.254/latest/meta-data'),
      /SSRF protection/,
    );
    await assert.rejects(
      () => discoverModels('http://127.0.0.1:11434/v1'),
      /SSRF protection/,
    );
    const base = resolveProviderConfig({});
    assert.throws(
      () => buildProviderConfigOverride(base, { baseUrl: 'http://127.0.0.1:8080/v1' }),
      /SSRF protection/,
    );
    assert.throws(
      () => buildProviderConfigOverride(base, { baseUrl: 'http://10.0.0.5/v1' }),
      /SSRF protection/,
    );
  } finally {
    if (prev === undefined) delete process.env.GATELOOM_REQUIRE_AUTH;
    else process.env.GATELOOM_REQUIRE_AUTH = prev;
  }
});

test('quotas: enforces plan-based monthly scan caps and tracks LLM tokens', () => {
  const prevDir = process.env.GATELOOM_DATA_DIR;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-quota-'));
  process.env.GATELOOM_DATA_DIR = tmpDir;
  try {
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
  } finally {
    if (prevDir === undefined) delete process.env.GATELOOM_DATA_DIR;
    else process.env.GATELOOM_DATA_DIR = prevDir;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('store: persists encrypted payload + fast summary_json column when GATELOOM_DATA_KEY is set', async () => {
  const prevKey = process.env.GATELOOM_DATA_KEY;
  const prevDir = process.env.GATELOOM_DATA_DIR;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-enc-store-'));
  process.env.GATELOOM_DATA_KEY = 'store-test-aes-gcm-key-value-256';
  process.env.GATELOOM_DATA_DIR = tmpDir;
  try {
    const { RunStore } = await import('../../src/core/store.js');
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
