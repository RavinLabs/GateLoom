import crypto from 'node:crypto';

const PREFIX = 'enc:v1:';

function deriveKey(raw = process.env.GATELOOM_DATA_KEY ?? ''): Buffer | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return crypto.createHash('sha256').update(trimmed).digest();
}

export function isPayloadEncryptionEnabled(): boolean {
  return deriveKey() !== null;
}

/**
 * Encrypts a JSON string with AES-256-GCM when GATELOOM_DATA_KEY is configured.
 * Returns plaintext unchanged when no key is set (zero-config local/offline mode).
 */
export function encryptPayload(plaintext: string): string {
  const key = deriveKey();
  if (!key) return plaintext;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

/**
 * Transparently decrypts `enc:v1:` AES-256-GCM rows while remaining backwards-compatible
 * with existing unencrypted plaintext JSON rows.
 */
export function decryptPayload(stored: string): string {
  if (!stored.startsWith(PREFIX)) return stored;
  const key = deriveKey();
  if (!key) {
    throw new Error('Encrypted scan payload encountered but GATELOOM_DATA_KEY is not set.');
  }
  const rest = stored.slice(PREFIX.length).split(':');
  if (rest.length !== 3) {
    throw new Error('Malformed encrypted payload envelope.');
  }
  const [ivHex, tagHex, dataHex] = rest;
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const plain = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
  return plain.toString('utf8');
}
