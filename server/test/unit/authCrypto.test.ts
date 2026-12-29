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
} from '../../src/authCrypto.js';
import { buildMagicLinkErrorHtml, buildOtpEmailContent } from '../../src/authEmailTemplate.js';

test('scrypt password hashing verifies valid passwords and rejects invalid ones', () => {
  const hash = hashPasswordScrypt('SuperStrongPassphrase!2026');
  assert.ok(hash.startsWith('scrypt$'));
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

test('OTP email template renders 6 digit tiles, one-click magic link & escapes HTML', () => {
  const email = buildOtpEmailContent({
    toEmail: 'alice+<test>@example.com',
    code: '482910',
    magicLinkUrl: 'https://gateloom.averqel.com/api/auth/email/magic?email=alice%40example.com&code=482910',
  });
  assert.equal(email.subject, '482910 is your GateLoom sign-in code');
  assert.ok(email.html.includes('Sign in to GateLoom'));
  assert.ok(email.html.includes('/api/auth/email/magic?'));
  assert.ok(email.html.includes('alice+&lt;test&gt;@example.com'));
  assert.ok(!email.html.includes('<test>'));
  for (const d of '482910') {
    assert.ok(email.html.includes(`>${d}</div>`));
  }
  const errHtml = buildMagicLinkErrorHtml('Expired <link>');
  assert.ok(errHtml.includes('Expired &lt;link&gt;'));
});
