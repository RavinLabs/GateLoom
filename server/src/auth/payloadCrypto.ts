import crypto from 'node:crypto';

const PREFIX_V1 = 'enc:v1:';
const PREFIX_V2 = 'enc:v2:';

function masterKey(raw = process.env.GATELOOM_DATA_KEY ?? ''): Buffer | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return crypto.createHash('sha256').update(trimmed).digest();
}

function tenantKey(base: Buffer, tenantId: string): Buffer {
  return crypto.createHmac('sha256', base).update(`gateloom-tenant:${tenantId}`).digest();
}

export function isPayloadEncryptionEnabled(): boolean {
  return masterKey() !== null;
}

/**
 * Encrypts a JSON string with AES-256-GCM using a per-tenant HMAC-derived key
 * and binds `tenantId` as GCM Additional Authenticated Data (AAD).
 * An encrypted row copied from Tenant A to Tenant B can never decrypt.
 * Returns plaintext unchanged when GATELOOM_DATA_KEY is unset (offline/local mode).
 */
export function encryptPayload(plaintext: string, tenantId = 'default'): string {
  const base = masterKey();
  if (!base) return plaintext;
  const iv = crypto.randomBytes(12);
  const key = tenantKey(base, tenantId);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(tenantId, 'utf8'));
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX_V2}${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

/**
 * Transparently decrypts `enc:v2:` (tenant-bound AAD) and legacy `enc:v1:` rows
 * while remaining backwards-compatible with plaintext JSON rows.
 */
export function decryptPayload(stored: string, tenantId = 'default'): string {
  const isV2 = stored.startsWith(PREFIX_V2);
  const isV1 = !isV2 && stored.startsWith(PREFIX_V1);
  if (!isV2 && !isV1) return stored;

  const base = masterKey();
  if (!base) {
    throw new Error('Encrypted scan payload encountered but GATELOOM_DATA_KEY is not set.');
  }
  const rest = stored.slice(isV2 ? PREFIX_V2.length : PREFIX_V1.length).split(':');
  if (rest.length !== 3) {
    throw new Error('Malformed encrypted payload envelope.');
  }
  const [ivHex, tagHex, dataHex] = rest;
  const key = isV2 ? tenantKey(base, tenantId) : base;
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  if (isV2) {
    decipher.setAAD(Buffer.from(tenantId, 'utf8'));
  }
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const plain = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
  return plain.toString('utf8');
}
