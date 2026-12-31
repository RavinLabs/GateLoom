import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { decryptPayload, encryptPayload } from '../auth/payloadCrypto.js';

export interface StoredComposerSessionMeta {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messageCount: number;
}

export interface StoredComposerSession extends StoredComposerSessionMeta {
  messages: unknown[];
}

const MAX_SESSIONS_PER_TENANT = 100;
const ID_RE = /^[\w.-]{1,80}$/;

function safeSessionId(raw: string): string | null {
  const trimmed = raw.trim();
  return ID_RE.test(trimmed) ? trimmed : null;
}

/**
 * Multi-tenant persistent Composer chat session store sharing `gateloom.db` (node:sqlite, WAL).
 * Encrypts full message transcripts with `enc:v2:` per-tenant AAD AES-256-GCM when GATELOOM_DATA_KEY is set.
 */
export class ComposerSessionsDb {
  private db: DatabaseSync | null = null;
  private dbPath = '';

  private ensureDb(): DatabaseSync | null {
    const dataDir = path.resolve(process.env.GATELOOM_DATA_DIR || path.join(process.cwd(), 'data'));
    const targetPath = path.join(dataDir, 'gateloom.db');
    if (this.db && this.dbPath === targetPath) return this.db;
    try {
      fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
      const db = new DatabaseSync(targetPath);
      db.exec(`
        PRAGMA journal_mode = WAL;
        PRAGMA busy_timeout = 5000;
        PRAGMA foreign_keys = ON;
        PRAGMA secure_delete = ON;
        CREATE TABLE IF NOT EXISTS composer_sessions (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL,
          title TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL,
          message_count INTEGER NOT NULL DEFAULT 0,
          payload TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_cs_tenant_updated
          ON composer_sessions (tenant_id, updated_at DESC);
      `);
      try {
        fs.chmodSync(targetPath, 0o600);
      } catch {
        // Ignore on non-POSIX filesystems
      }
      this.db = db;
      this.dbPath = targetPath;
      return db;
    } catch {
      return null;
    }
  }

  list(tenantId: string): StoredComposerSessionMeta[] {
    const db = this.ensureDb();
    if (!db) return [];
    const rows = db
      .prepare(
        `SELECT id, title, created_at AS createdAt, updated_at AS updatedAt, message_count AS messageCount
         FROM composer_sessions WHERE tenant_id = ? ORDER BY updated_at DESC LIMIT ?`,
      )
      .all(tenantId, MAX_SESSIONS_PER_TENANT) as unknown as StoredComposerSessionMeta[];
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      createdAt: Number(r.createdAt),
      updatedAt: Number(r.updatedAt),
      messageCount: Number(r.messageCount),
    }));
  }

  get(tenantId: string, rawId: string): StoredComposerSession | null {
    const id = safeSessionId(rawId);
    const db = this.ensureDb();
    if (!id || !db) return null;
    const row = db
      .prepare(
        `SELECT id, title, created_at AS createdAt, updated_at AS updatedAt, message_count AS messageCount, payload
         FROM composer_sessions WHERE id = ? AND tenant_id = ?`,
      )
      .get(id, tenantId) as
      | { id: string; title: string; createdAt: number; updatedAt: number; messageCount: number; payload: string }
      | undefined;
    if (!row) return null;
    try {
      const parsed = JSON.parse(decryptPayload(row.payload, tenantId)) as { messages?: unknown[] };
      return {
        id: row.id,
        title: row.title,
        createdAt: Number(row.createdAt),
        updatedAt: Number(row.updatedAt),
        messageCount: Number(row.messageCount),
        messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      };
    } catch {
      return null;
    }
  }

  upsert(tenantId: string, session: StoredComposerSession): StoredComposerSessionMeta | null {
    const id = safeSessionId(session.id);
    const db = this.ensureDb();
    if (!id || !db) return null;
    const title = (session.title || 'New session').trim().slice(0, 120) || 'New session';
    const createdAt = Number.isFinite(session.createdAt) ? Math.floor(session.createdAt) : Date.now();
    const updatedAt = Number.isFinite(session.updatedAt) ? Math.floor(session.updatedAt) : Date.now();
    const messages = Array.isArray(session.messages) ? session.messages : [];
    const payload = encryptPayload(JSON.stringify({ messages }), tenantId);

    // Prevent overwriting another tenant's session with the same ID.
    const owner = db.prepare('SELECT tenant_id FROM composer_sessions WHERE id = ?').get(id) as
      | { tenant_id: string }
      | undefined;
    if (owner && owner.tenant_id !== tenantId) return null;

    db.prepare(
      `INSERT INTO composer_sessions (id, tenant_id, title, created_at, updated_at, message_count, payload)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         updated_at = excluded.updated_at,
         message_count = excluded.message_count,
         payload = excluded.payload
       WHERE tenant_id = excluded.tenant_id`,
    ).run(id, tenantId, title, createdAt, updatedAt, messages.length, payload);

    db.prepare(
      `DELETE FROM composer_sessions WHERE tenant_id = ? AND id NOT IN (
         SELECT id FROM composer_sessions WHERE tenant_id = ? ORDER BY updated_at DESC LIMIT ?
       )`,
    ).run(tenantId, tenantId, MAX_SESSIONS_PER_TENANT);

    return { id, title, createdAt, updatedAt, messageCount: messages.length };
  }

  rename(tenantId: string, rawId: string, rawTitle: string): boolean {
    const id = safeSessionId(rawId);
    const title = rawTitle.trim().slice(0, 120);
    const db = this.ensureDb();
    if (!id || !title || !db) return false;
    const res = db
      .prepare('UPDATE composer_sessions SET title = ?, updated_at = ? WHERE id = ? AND tenant_id = ?')
      .run(title, Date.now(), id, tenantId);
    return Number(res.changes ?? 0) > 0;
  }

  remove(tenantId: string, rawId: string): boolean {
    const id = safeSessionId(rawId);
    const db = this.ensureDb();
    if (!id || !db) return false;
    const res = db.prepare('DELETE FROM composer_sessions WHERE id = ? AND tenant_id = ?').run(id, tenantId);
    return Number(res.changes ?? 0) > 0;
  }
}
