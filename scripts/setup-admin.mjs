#!/usr/bin/env node
/**
 * Local-only helper to generate independent Super Admin credentials for `.env`.
 * Prints ready-to-paste lines to stdout — NEVER writes to git-tracked files.
 *
 * Usage:
 *   node scripts/setup-admin.mjs admin@yourdomain.com "YourStrongPassphraseHere"
 */
import crypto from 'node:crypto';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buf) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

const [, , rawEmail, password] = process.argv;
if (!rawEmail || !password) {
  console.error('Usage: node scripts/setup-admin.mjs <admin-email> "<strong-password>"');
  process.exit(1);
}
if (password.length < 12) {
  console.error('Error: Please use a passphrase of at least 12 characters.');
  process.exit(1);
}

const email = rawEmail.trim().toLowerCase();
const salt = crypto.randomBytes(16).toString('hex');
const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
const passwordHash = `scrypt$${salt}$${derived.toString('hex')}`;
const totpSecret = base32Encode(crypto.randomBytes(20));
const otpauth = `otpauth://totp/${encodeURIComponent(`GateLoom:${email}`)}?secret=${totpSecret}&issuer=GateLoom&algorithm=SHA1&digits=6&period=30`;

console.log('\n# Paste these into your PRIVATE .env (NEVER commit to git):\n');
console.log(`ADMIN_EMAIL=${email}`);
console.log(`ADMIN_PASSWORD_HASH=${passwordHash}`);
console.log(`ADMIN_TOTP_SECRET=${totpSecret}`);
console.log('\n# Add this secret to Google Authenticator (manual key or otpauth URI):');
console.log(`# Manual Key: ${totpSecret}`);
console.log(`# URI: ${otpauth}\n`);
