import crypto from 'node:crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const SCRYPT_KEYLEN = 64;
const SCRYPT_COST = 16384;
const SCRYPT_COST_V2 = 32768;
const SCRYPT_BLOCK_SIZE = 8;
const SCRYPT_PARALLEL = 1;

/**
 * Hash a password using Node's built-in `crypto.scrypt` with a random 16-byte salt
 * and N=32768, r=8, p=1 (`scrypt2$<N>$<r>$<p>$<saltHex>$<hashHex>`).
 */
export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_COST_V2,
    r: SCRYPT_BLOCK_SIZE,
    p: SCRYPT_PARALLEL,
    maxmem: 64 * 1024 * 1024,
  });
  return `scrypt2$${SCRYPT_COST_V2}$${SCRYPT_BLOCK_SIZE}$${SCRYPT_PARALLEL}$${salt}$${derived.toString('hex')}`;
}

/**
 * Verify a password against either `scrypt2$<N>$<r>$<p>$<saltHex>$<hashHex>`
 * or legacy `scrypt$<saltHex>$<hashHex>` in constant time.
 */
export function verifyPasswordScrypt(password: string, stored: string): boolean {
  if (!password || !stored) return false;
  const parts = stored.split('$');
  let cost = SCRYPT_COST;
  let blockSize = SCRYPT_BLOCK_SIZE;
  let parallel = SCRYPT_PARALLEL;
  let salt = '';
  let expectedHex = '';
  if (parts.length === 6 && parts[0] === 'scrypt2') {
    cost = Number(parts[1]);
    blockSize = Number(parts[2]);
    parallel = Number(parts[3]);
    salt = parts[4];
    expectedHex = parts[5];
    if (!Number.isInteger(cost) || cost < 1024 || cost > 131072 || !Number.isInteger(blockSize) || !Number.isInteger(parallel)) {
      return false;
    }
  } else if (parts.length === 3 && parts[0] === 'scrypt') {
    salt = parts[1];
    expectedHex = parts[2];
  } else {
    return false;
  }
  if (!salt || !expectedHex) return false;
  try {
    const expected = Buffer.from(expectedHex, 'hex');
    if (expected.length === 0) return false;
    const derived = crypto.scryptSync(password, salt, expected.length, {
      N: cost,
      r: blockSize,
      p: parallel,
      maxmem: 128 * 1024 * 1024,
    });
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/** Generate a cryptographically secure 6-digit numeric OTP code. */
export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

/** Hash an email + OTP pair with SHA-256 so raw OTPs are never stored in SQLite. */
export function hashOtpCode(email: string, code: string): string {
  return crypto
    .createHash('sha256')
    .update(`${email.trim().toLowerCase()}:${code.trim()}`)
    .digest('hex');
}

/** Encode raw bytes as RFC 4648 Base32 (no padding) for Google Authenticator secrets. */
export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

/** Decode an RFC 4648 Base32 secret (ignoring spaces/padding). */
export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/=+$/g, '').replace(/\s+/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error('Invalid Base32 character in TOTP secret');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** Generate a fresh 160-bit Base32 TOTP secret for Google Authenticator. */
export function generateTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20));
}

/** Compute an RFC 6238 6-digit TOTP code for a given time counter. */
export function computeTotpCode(secretBase32: string, counter: number): string {
  const key = base32Decode(secretBase32);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter), 0);
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const codeInt =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(codeInt % 1_000_000).padStart(6, '0');
}

/**
 * Verify a 6-digit RFC 6238 TOTP code against a Base32 secret (±window steps of 30s).
 * Optionally rejects any step `<= lastUsedStep` to prevent code replay within the validity window.
 */
export function verifyTotp(
  secretBase32: string,
  token: string,
  nowMs = Date.now(),
  window = 1,
  lastUsedStep?: number,
): boolean {
  return verifyTotpStep(secretBase32, token, nowMs, window, lastUsedStep) !== null;
}

/** Returns the matched 30s time step counter when valid (and newer than `lastUsedStep`), or `null`. */
export function verifyTotpStep(
  secretBase32: string,
  token: string,
  nowMs = Date.now(),
  window = 1,
  lastUsedStep?: number,
): number | null {
  const clean = token.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean) || !secretBase32) return null;
  const currentStep = Math.floor(nowMs / 30_000);
  const providedBuf = Buffer.from(clean, 'utf8');
  let matchedStep: number | null = null;
  try {
    for (let delta = -window; delta <= window; delta++) {
      const step = currentStep + delta;
      if (typeof lastUsedStep === 'number' && step <= lastUsedStep) continue;
      const candidate = computeTotpCode(secretBase32, step);
      const candidateBuf = Buffer.from(candidate, 'utf8');
      if (candidateBuf.length === providedBuf.length && crypto.timingSafeEqual(candidateBuf, providedBuf)) {
        matchedStep = step;
      }
    }
  } catch {
    return null;
  }
  return matchedStep;
}

/** Build an `otpauth://` URI compatible with Google Authenticator, Authy, and 1Password. */
export function buildOtpAuthUri(secretBase32: string, accountEmail: string, issuer = 'GateLoom'): string {
  const label = encodeURIComponent(`${issuer}:${accountEmail}`);
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer,
    algorithm: 'SHA1',
    digits: '6',
    period: '30',
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** True when the independent Super Admin credentials (email + scrypt hash + TOTP) are configured. */
export function isAdminAuthConfigured(): boolean {
  return Boolean(
    process.env.ADMIN_EMAIL?.trim() &&
      process.env.ADMIN_PASSWORD_HASH?.trim() &&
      process.env.ADMIN_TOTP_SECRET?.trim(),
  );
}

/** Constant-time check comparing an input email digest against server-side `ADMIN_EMAIL`. */
export function isConfiguredAdminEmail(rawEmail: string): boolean {
  const configured = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!configured) return false;
  const candidate = normalizeEmail(rawEmail);
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(configured).digest();
  return crypto.timingSafeEqual(a, b);
}
