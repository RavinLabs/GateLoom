import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildOtpAuthUri,
  computeTotpCode,
  generateOtpCode,
  generateTotpSecret,
  hashOtpCode,
  hashPasswordScrypt,
  isConfiguredAdminEmail,
  verifyPasswordScrypt,
  verifyTotp,
} from '../../src/auth/authCrypto.js';

test('scrypt password hashing verifies valid passwords and rejects invalid ones', () => {
  const hash = hashPasswordScrypt('SuperStrongPassphrase!2026');
  assert.ok(hash.startsWith('scrypt2$32768$8$1$'));
  assert.equal(verifyPasswordScrypt('SuperStrongPassphrase!2026', hash), true);
  assert.equal(verifyPasswordScrypt('wrong-password', hash), false);
  assert.equal(verifyPasswordScrypt('SuperStrongPassphrase!2026', 'invalid-format'), false);
});

test('OTP generation and hashing are 6-digit and email-scoped', () => {
  const code = generateOtpCode();
  assert.match(code, /^\d{6}$/);
  assert.equal(hashOtpCode('Alice@Example.com', code), hashOtpCode('alice@example.com', code));
  assert.notEqual(hashOtpCode('alice@example.com', code), hashOtpCode('bob@example.com', code));
});

test('RFC 6238 TOTP verifies current and ±1 window codes and rejects invalid tokens', () => {
  const secret = generateTotpSecret();
  const nowMs = 1_700_000_000_000;
  const step = Math.floor(nowMs / 30_000);
  const current = computeTotpCode(secret, step);
  const prev = computeTotpCode(secret, step - 1);
  const far = computeTotpCode(secret, step + 3);
  assert.equal(verifyTotp(secret, current, nowMs), true);
  assert.equal(verifyTotp(secret, prev, nowMs), true);
  assert.equal(verifyTotp(secret, far, nowMs), false);
  assert.equal(verifyTotp(secret, '12ab56', nowMs), false);

  const uri = buildOtpAuthUri(secret, 'owner@example.com');
  assert.ok(uri.startsWith('otpauth://totp/GateLoom%3Aowner%40example.com?'));
  assert.ok(uri.includes(`secret=${secret}`));
});

test('isConfiguredAdminEmail matches case-insensitively without exposing secret', () => {
  const prev = process.env.ADMIN_EMAIL;
  process.env.ADMIN_EMAIL = 'Owner@Example.com';
  try {
    assert.equal(isConfiguredAdminEmail('owner@example.com'), true);
    assert.equal(isConfiguredAdminEmail('OWNER@EXAMPLE.COM'), true);
    assert.equal(isConfiguredAdminEmail('user@example.com'), false);
  } finally {
    if (prev === undefined) delete process.env.ADMIN_EMAIL;
    else process.env.ADMIN_EMAIL = prev;
  }
});
