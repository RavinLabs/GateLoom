import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.env.GATELOOM_DATA_DIR || path.join(process.cwd(), 'data'));
const DB_FILE = path.join(DATA_DIR, 'gateloom.db');
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days
const HANDOFF_TTL_MS = 1000 * 60 * 2; // 2 minutes

export type UserRole = 'user' | 'super_admin';
export type UserPlan = 'free' | 'pro' | 'team';
export type ClientKind = 'web' | 'electron';

export interface AuthUser {
  id: string;
  login: string;
  avatarUrl: string;
  role: UserRole;
  plan: UserPlan;
  suspended: boolean;
  createdAt: string;
  lastLoginAt: string;
}

export interface AuditEventRow {
  id: number;
  userId: string | null;
  action: string;
  requestId: string | null;
  ts: string;
}

export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function adminLogins(): Set<string> {
  return new Set(
    (process.env.GATELOOM_ADMIN_GITHUB_LOGINS ?? '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * Auth & SaaS metadata store sharing `gateloom.db` (built-in `node:sqlite`, WAL mode).
 * Stores ONLY account metadata, hashed session tokens, and audit events — never passwords,
 * raw GitHub OAuth access tokens, or user LLM API keys.
 */
export class AuthDb {
  private db: DatabaseSync | null = null;
  private handoffCodes = new Map<string, { token: string; user: AuthUser; expiresAt: number }>();

  constructor(dbPath = DB_FILE) {
    try {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true, mode: 0o700 });
      const db = new DatabaseSync(dbPath);
      db.exec(`
        PRAGMA journal_mode = WAL;
        PRAGMA busy_timeout = 5000;
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          login TEXT NOT NULL,
          avatar_url TEXT NOT NULL DEFAULT '',
          role TEXT NOT NULL DEFAULT 'user',
          plan TEXT NOT NULL DEFAULT 'free',
          suspended INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          last_login_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS sessions (
          token_hash TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          client TEXT NOT NULL DEFAULT 'web',
          expires_at TEXT NOT NULL,
          last_seen_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id);
        CREATE TABLE IF NOT EXISTS audit_events (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id TEXT,
          action TEXT NOT NULL,
          request_id TEXT,
          ts TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit_events (ts DESC);
      `);
      try {
        db.exec('ALTER TABLE users ADD COLUMN suspended INTEGER NOT NULL DEFAULT 0');
      } catch {
        // Column already exists
      }
      try {
        fs.chmodSync(dbPath, 0o600);
      } catch {
        // Ignore on filesystems without POSIX modes
      }
      this.db = db;
    } catch {
      this.db = null;
    }
  }

  upsertGitHubUser(profile: { id: string; login: string; avatarUrl: string }): AuthUser {
    const now = new Date().toISOString();
    const admins = adminLogins();
    const isAdmin = admins.has(profile.login.toLowerCase());
    if (!this.db) {
      return {
        id: profile.id,
        login: profile.login,
        avatarUrl: profile.avatarUrl,
        role: isAdmin ? 'super_admin' : 'user',
        plan: 'free',
        suspended: false,
        createdAt: now,
        lastLoginAt: now,
      };
    }
    const existing = this.db.prepare('SELECT id, role, plan, suspended, created_at FROM users WHERE id = ?').get(profile.id) as
      | { id: string; role: UserRole; plan: UserPlan; suspended: number; created_at: string }
      | undefined;
    const role: UserRole = isAdmin ? 'super_admin' : existing?.role ?? 'user';
    const plan: UserPlan = existing?.plan ?? 'free';
    const suspended = Boolean(existing?.suspended);
    const createdAt = existing?.created_at ?? now;
    this.db
      .prepare(
        `INSERT INTO users (id, login, avatar_url, role, plan, suspended, created_at, last_login_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           login = excluded.login,
           avatar_url = excluded.avatar_url,
           role = excluded.role,
           last_login_at = excluded.last_login_at`,
      )
      .run(profile.id, profile.login, profile.avatarUrl, role, plan, suspended ? 1 : 0, createdAt, now);
    return {
      id: profile.id,
      login: profile.login,
      avatarUrl: profile.avatarUrl,
      role,
      plan,
      suspended,
      createdAt,
      lastLoginAt: now,
    };
  }

  createSession(userId: string, client: ClientKind): { rawToken: string; expiresAt: string } {
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashToken(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
    if (this.db) {
      this.db
        .prepare('INSERT INTO sessions (token_hash, user_id, client, expires_at, last_seen_at) VALUES (?, ?, ?, ?, ?)')
        .run(tokenHash, userId, client, expiresAt, now.toISOString());
    }
    return { rawToken, expiresAt };
  }

  verifySession(rawToken: string | undefined): AuthUser | null {
    if (!rawToken || !this.db) return null;
    const tokenHash = hashToken(rawToken);
    const row = this.db
      .prepare(
        `SELECT u.id, u.login, u.avatar_url, u.role, u.plan, u.suspended, u.created_at, u.last_login_at, s.expires_at
         FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`,
      )
      .get(tokenHash) as
      | {
          id: string;
          login: string;
          avatar_url: string;
          role: UserRole;
          plan: UserPlan;
          suspended: number;
          created_at: string;
          last_login_at: string;
          expires_at: string;
        }
      | undefined;
    if (!row || row.suspended) return null;
    if (Date.parse(row.expires_at) <= Date.now()) {
      this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
      return null;
    }
    this.db.prepare('UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?').run(new Date().toISOString(), tokenHash);
    return {
      id: row.id,
      login: row.login,
      avatarUrl: row.avatar_url,
      role: row.role,
      plan: row.plan,
      suspended: Boolean(row.suspended),
      createdAt: row.created_at,
      lastLoginAt: row.last_login_at,
    };
  }

  revokeSession(rawToken: string | undefined): void {
    if (!rawToken || !this.db) return;
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(rawToken));
  }

  createHandoffCode(token: string, user: AuthUser): string {
    const code = crypto.randomBytes(24).toString('base64url');
    this.handoffCodes.set(code, { token, user, expiresAt: Date.now() + HANDOFF_TTL_MS });
    return code;
  }

  consumeHandoffCode(code: string): { token: string; user: AuthUser } | null {
    const entry = this.handoffCodes.get(code);
    this.handoffCodes.delete(code);
    if (!entry || entry.expiresAt <= Date.now()) return null;
    return { token: entry.token, user: entry.user };
  }

  deleteAccount(userId: string): void {
    if (!this.db) return;
    this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
    this.db.prepare('DELETE FROM users WHERE id = ?').run(userId);
  }

  logEvent(action: string, userId: string | null, requestId?: string): void {
    if (!this.db) return;
    this.db
      .prepare('INSERT INTO audit_events (user_id, action, request_id, ts) VALUES (?, ?, ?, ?)')
      .run(userId, action, requestId ?? null, new Date().toISOString());
  }

  setSuspended(userId: string, suspended: boolean): boolean {
    if (!this.db) return false;
    const res = this.db.prepare('UPDATE users SET suspended = ? WHERE id = ?').run(suspended ? 1 : 0, userId);
    if (suspended) this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
    return Number(res.changes) > 0;
  }

  setPlan(userId: string, plan: UserPlan): boolean {
    if (!this.db) return false;
    const res = this.db.prepare('UPDATE users SET plan = ? WHERE id = ?').run(plan, userId);
    return Number(res.changes) > 0;
  }

  adminOverview() {
    if (!this.db) {
      return { users: [], activeSessions: 0, suspendedUsers: 0, recentEvents: [] as AuditEventRow[], totalUsers: 0 };
    }
    const hasScansTable = Boolean(
      this.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'scans'").get(),
    );
    const users = this.db
      .prepare(
        hasScansTable
          ? `SELECT u.id, u.login, u.avatar_url AS avatarUrl, u.role, u.plan, u.suspended, u.created_at AS createdAt, u.last_login_at AS lastLoginAt,
                    (SELECT COUNT(*) FROM scans sc WHERE sc.tenant_id = u.id) AS scanCount
             FROM users u ORDER BY u.last_login_at DESC LIMIT 200`
          : `SELECT u.id, u.login, u.avatar_url AS avatarUrl, u.role, u.plan, u.suspended, u.created_at AS createdAt, u.last_login_at AS lastLoginAt,
                    0 AS scanCount
             FROM users u ORDER BY u.last_login_at DESC LIMIT 200`,
      )
      .all() as Array<Record<string, unknown>>;
    const sessRow = this.db
      .prepare('SELECT COUNT(*) AS n FROM sessions WHERE expires_at > ?')
      .get(new Date().toISOString()) as { n: number } | undefined;
    const recentEvents = this.db
      .prepare('SELECT id, user_id AS userId, action, request_id AS requestId, ts FROM audit_events ORDER BY id DESC LIMIT 120')
      .all() as unknown as AuditEventRow[];
    const normalized = users.map((u) => ({ ...u, suspended: Boolean(u.suspended), scanCount: Number(u.scanCount ?? 0) }));
    return {
      totalUsers: normalized.length,
      suspendedUsers: normalized.filter((u) => u.suspended).length,
      activeSessions: Number(sessRow?.n ?? 0),
      users: normalized,
      recentEvents,
    };
  }
}
