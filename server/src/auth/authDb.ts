import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.env.GATELOOM_DATA_DIR || path.join(process.cwd(), 'data'));
const DB_FILE = path.join(DATA_DIR, 'gateloom.db');
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days
const SESSION_RENEW_THRESHOLD_MS = 1000 * 60 * 60 * 24 * 7; // renew when < 7 days left
const SESSION_MAX_LIFETIME_MS = 1000 * 60 * 60 * 24 * 90; // 90-day absolute cap
const HANDOFF_TTL_MS = 1000 * 60 * 2; // 2 minutes

export type UserRole = 'user' | 'super_admin';
export type UserPlan = 'free' | 'pro' | 'team';
export type ClientKind = 'web' | 'electron' | 'mcp';

export interface ActiveSessionInfo {
  id: string;
  client: ClientKind;
  deviceLabel: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface AuthUser {
  id: string;
  login: string;
  displayName?: string;
  email?: string;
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

/**
 * Auth & SaaS metadata store sharing `gateloom.db` (built-in `node:sqlite`, WAL mode).
 * Stores ONLY account metadata, hashed session tokens, hashed short-lived email OTPs,
 * and audit events — never passwords, raw GitHub OAuth access tokens, or user LLM API keys.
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
        PRAGMA foreign_keys = ON;
        PRAGMA secure_delete = ON;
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
        CREATE TABLE IF NOT EXISTS email_otps (
          email TEXT PRIMARY KEY,
          code_hash TEXT NOT NULL,
          attempts INTEGER NOT NULL DEFAULT 0,
          expires_at TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS github_installations (
          installation_id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          account_login TEXT NOT NULL,
          account_type TEXT NOT NULL DEFAULT 'User',
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_gh_inst_user ON github_installations (user_id);
      `);
      try {
        db.exec('ALTER TABLE users ADD COLUMN suspended INTEGER NOT NULL DEFAULT 0');
      } catch {
        // Column already exists
      }
      try {
        db.exec("ALTER TABLE users ADD COLUMN display_name TEXT NOT NULL DEFAULT ''");
      } catch {
        // Column already exists
      }
      try {
        db.exec("ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT ''");
      } catch {
        // Column already exists
      }
      try {
        db.exec('ALTER TABLE github_installations ADD COLUMN cached_repos_json TEXT');
      } catch {
        // Column already exists
      }
      try {
        db.exec("ALTER TABLE sessions ADD COLUMN id TEXT NOT NULL DEFAULT ''");
      } catch {
        // Column already exists
      }
      try {
        db.exec("ALTER TABLE sessions ADD COLUMN device_label TEXT NOT NULL DEFAULT ''");
      } catch {
        // Column already exists
      }
      try {
        db.exec("ALTER TABLE sessions ADD COLUMN created_at TEXT NOT NULL DEFAULT ''");
      } catch {
        // Column already exists
      }
      try {
        db.exec('ALTER TABLE github_installations ADD COLUMN repos_synced_at TEXT');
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

  upsertGitHubUser(profile: { id: string; login: string; avatarUrl: string; displayName?: string; email?: string }): AuthUser {
    const now = new Date().toISOString();
    // GitHub OAuth accounts are always standard users; Super Admin is strictly decoupled.
    const role: UserRole = 'user';
    const displayName = (profile.displayName ?? '').trim();
    const email = (profile.email ?? '').trim();
    if (!this.db) {
      return {
        id: profile.id,
        login: profile.login,
        displayName,
        email,
        avatarUrl: profile.avatarUrl,
        role,
        plan: 'free',
        suspended: false,
        createdAt: now,
        lastLoginAt: now,
      };
    }
    const existing = this.db.prepare('SELECT id, plan, suspended, created_at FROM users WHERE id = ?').get(profile.id) as
      | { id: string; plan: UserPlan; suspended: number; created_at: string }
      | undefined;
    const plan: UserPlan = existing?.plan ?? 'free';
    const suspended = Boolean(existing?.suspended);
    const createdAt = existing?.created_at ?? now;
    this.db
      .prepare(
        `INSERT INTO users (id, login, display_name, email, avatar_url, role, plan, suspended, created_at, last_login_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           login = excluded.login,
           display_name = excluded.display_name,
           email = excluded.email,
           avatar_url = excluded.avatar_url,
           last_login_at = excluded.last_login_at`,
      )
      .run(profile.id, profile.login, displayName, email, profile.avatarUrl, role, plan, suspended ? 1 : 0, createdAt, now);
    return {
      id: profile.id,
      login: profile.login,
      displayName,
      email,
      avatarUrl: profile.avatarUrl,
      role,
      plan,
      suspended,
      createdAt,
      lastLoginAt: now,
    };
  }

  /** Create or update an email-authenticated user (normal OTP user or independent Super Admin). */
  upsertEmailUser(email: string, role: UserRole = 'user'): AuthUser {
    const normalized = email.trim().toLowerCase();
    const prefix = role === 'super_admin' ? 'admin' : 'email';
    const id = `${prefix}:${crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 16)}`;
    const now = new Date().toISOString();
    if (!this.db) {
      return { id, login: normalized, avatarUrl: '', role, plan: role === 'super_admin' ? 'team' : 'free', suspended: false, createdAt: now, lastLoginAt: now };
    }
    const existing = this.db.prepare('SELECT id, plan, suspended, created_at FROM users WHERE id = ?').get(id) as
      | { id: string; plan: UserPlan; suspended: number; created_at: string }
      | undefined;
    const plan: UserPlan = existing?.plan ?? (role === 'super_admin' ? 'team' : 'free');
    const suspended = role === 'super_admin' ? false : Boolean(existing?.suspended);
    const createdAt = existing?.created_at ?? now;
    this.db
      .prepare(
        `INSERT INTO users (id, login, avatar_url, role, plan, suspended, created_at, last_login_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           login = excluded.login,
           role = excluded.role,
           last_login_at = excluded.last_login_at`,
      )
      .run(id, normalized, '', role, plan, suspended ? 1 : 0, createdAt, now);
    return { id, login: normalized, avatarUrl: '', role, plan, suspended, createdAt, lastLoginAt: now };
  }

  saveEmailOtp(email: string, codeHash: string, ttlMs = 10 * 60 * 1000): void {
    if (!this.db) return;
    const normalized = email.trim().toLowerCase();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlMs).toISOString();
    this.db
      .prepare(
        `INSERT INTO email_otps (email, code_hash, attempts, expires_at, created_at)
         VALUES (?, ?, 0, ?, ?)
         ON CONFLICT(email) DO UPDATE SET
           code_hash = excluded.code_hash,
           attempts = 0,
           expires_at = excluded.expires_at,
           created_at = excluded.created_at`,
      )
      .run(normalized, codeHash, expiresAt, now.toISOString());
  }

  verifyAndConsumeEmailOtp(
    email: string,
    codeHash: string,
    maxAttempts = 5,
  ): { ok: boolean; reason?: 'missing' | 'expired' | 'too_many_attempts' | 'mismatch' } {
    if (!this.db) return { ok: false, reason: 'missing' };
    const normalized = email.trim().toLowerCase();
    const row = this.db
      .prepare('SELECT code_hash, attempts, expires_at FROM email_otps WHERE email = ?')
      .get(normalized) as { code_hash: string; attempts: number; expires_at: string } | undefined;
    if (!row) return { ok: false, reason: 'missing' };
    if (Date.parse(row.expires_at) <= Date.now()) {
      this.db.prepare('DELETE FROM email_otps WHERE email = ?').run(normalized);
      return { ok: false, reason: 'expired' };
    }
    if (row.attempts >= maxAttempts) {
      this.db.prepare('DELETE FROM email_otps WHERE email = ?').run(normalized);
      return { ok: false, reason: 'too_many_attempts' };
    }
    const a = Buffer.from(row.code_hash, 'hex');
    const b = Buffer.from(codeHash, 'hex');
    const match = a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
    if (!match) {
      const nextAttempts = row.attempts + 1;
      if (nextAttempts >= maxAttempts) {
        this.db.prepare('DELETE FROM email_otps WHERE email = ?').run(normalized);
        return { ok: false, reason: 'too_many_attempts' };
      }
      this.db.prepare('UPDATE email_otps SET attempts = ? WHERE email = ?').run(nextAttempts, normalized);
      return { ok: false, reason: 'mismatch' };
    }
    this.db.prepare('DELETE FROM email_otps WHERE email = ?').run(normalized);
    return { ok: true };
  }

  createSession(userId: string, client: ClientKind, deviceLabel = ''): { id: string; rawToken: string; expiresAt: string } {
    const id = `sid_${crypto.randomBytes(9).toString('base64url')}`;
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashToken(rawToken);
    const now = new Date();
    const nowIso = now.toISOString();
    const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
    const safeLabel = deviceLabel.trim().slice(0, 80);
    if (this.db) {
      this.db
        .prepare(
          'INSERT INTO sessions (id, token_hash, user_id, client, device_label, created_at, expires_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .run(id, tokenHash, userId, client, safeLabel, nowIso, expiresAt, nowIso);
    }
    return { id, rawToken, expiresAt };
  }

  getMcpTokenStatus(userId: string): { active: boolean; expiresAt: string | null; lastSeenAt: string | null } {
    if (!this.db) return { active: false, expiresAt: null, lastSeenAt: null };
    const row = this.db
      .prepare(
        `SELECT expires_at, last_seen_at FROM sessions
         WHERE user_id = ? AND client = 'mcp' ORDER BY expires_at DESC LIMIT 1`,
      )
      .get(userId) as { expires_at: string; last_seen_at: string } | undefined;
    if (!row || Date.parse(row.expires_at) <= Date.now()) {
      return { active: false, expiresAt: null, lastSeenAt: null };
    }
    return { active: true, expiresAt: row.expires_at, lastSeenAt: row.last_seen_at };
  }

  issueMcpToken(userId: string, deviceLabel = 'MCP Client'): { rawToken: string; expiresAt: string } {
    const id = `sid_${crypto.randomBytes(9).toString('base64url')}`;
    const rawToken = `gl_mcp_${crypto.randomBytes(24).toString('base64url')}`;
    const tokenHash = hashToken(rawToken);
    const now = new Date();
    const nowIso = now.toISOString();
    const expiresAt = new Date(now.getTime() + SESSION_MAX_LIFETIME_MS).toISOString();
    if (this.db) {
      this.db.prepare("DELETE FROM sessions WHERE user_id = ? AND client = 'mcp'").run(userId);
      this.db
        .prepare(
          'INSERT INTO sessions (id, token_hash, user_id, client, device_label, created_at, expires_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .run(id, tokenHash, userId, 'mcp', deviceLabel.trim().slice(0, 80), nowIso, expiresAt, nowIso);
    }
    return { rawToken, expiresAt };
  }

  revokeMcpToken(userId: string): number {
    if (!this.db) return 0;
    const res = this.db.prepare("DELETE FROM sessions WHERE user_id = ? AND client = 'mcp'").run(userId);
    return Number(res.changes ?? 0);
  }

  verifySessionWithMeta(rawToken: string | undefined): { user: AuthUser; renewed: boolean; expiresAt: string } | null {
    if (!rawToken || !this.db) return null;
    const tokenHash = hashToken(rawToken);
    const row = this.db
      .prepare(
        `SELECT u.id, u.login, u.display_name, u.email, u.avatar_url, u.role, u.plan, u.suspended, u.created_at, u.last_login_at,
                s.client, s.created_at AS session_created_at, s.expires_at, s.last_seen_at
         FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`,
      )
      .get(tokenHash) as
      | {
          id: string;
          login: string;
          display_name: string;
          email: string;
          avatar_url: string;
          role: UserRole;
          plan: UserPlan;
          suspended: number;
          created_at: string;
          last_login_at: string;
          client: ClientKind;
          session_created_at: string;
          expires_at: string;
          last_seen_at: string;
        }
      | undefined;
    if (!row || row.suspended) return null;
    const nowMs = Date.now();
    const expiresMs = Date.parse(row.expires_at);
    if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) {
      this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
      return null;
    }
    let nextExpiresAt = row.expires_at;
    let renewed = false;
    // Sliding session renewal: extend active web/electron sessions when < 7 days left (90-day max lifetime).
    if (row.client !== 'mcp' && expiresMs - nowMs < SESSION_RENEW_THRESHOLD_MS) {
      const createdMs = Date.parse(row.session_created_at || '') || nowMs;
      const maxExpiresMs = createdMs + SESSION_MAX_LIFETIME_MS;
      const candidateMs = Math.min(nowMs + SESSION_TTL_MS, maxExpiresMs);
      if (candidateMs > expiresMs + 60_000) {
        nextExpiresAt = new Date(candidateMs).toISOString();
        renewed = true;
        this.db
          .prepare('UPDATE sessions SET expires_at = ?, last_seen_at = ? WHERE token_hash = ?')
          .run(nextExpiresAt, new Date(nowMs).toISOString(), tokenHash);
      }
    }
    if (!renewed) {
      // Throttle session last_seen_at writes to once per 60s so read endpoints avoid a SQLite write lock.
      const lastSeenMs = Date.parse(row.last_seen_at || '');
      if (!Number.isFinite(lastSeenMs) || nowMs - lastSeenMs >= 60_000) {
        this.db.prepare('UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?').run(new Date(nowMs).toISOString(), tokenHash);
      }
    }
    return {
      user: {
        id: row.id,
        login: row.login,
        displayName: row.display_name || undefined,
        email: row.email || undefined,
        avatarUrl: row.avatar_url,
        role: row.role,
        plan: row.plan,
        suspended: Boolean(row.suspended),
        createdAt: row.created_at,
        lastLoginAt: row.last_login_at,
      },
      renewed,
      expiresAt: nextExpiresAt,
    };
  }

  verifySession(rawToken: string | undefined): AuthUser | null {
    return this.verifySessionWithMeta(rawToken)?.user ?? null;
  }

  listActiveSessions(userId: string, currentRawToken?: string): ActiveSessionInfo[] {
    if (!this.db) return [];
    const currentHash = currentRawToken ? hashToken(currentRawToken) : '';
    const rows = this.db
      .prepare(
        `SELECT id, token_hash, client, device_label, created_at, last_seen_at, expires_at
         FROM sessions WHERE user_id = ? AND expires_at > ?
         ORDER BY last_seen_at DESC`,
      )
      .all(userId, new Date().toISOString()) as Array<{
      id: string;
      token_hash: string;
      client: ClientKind;
      device_label: string;
      created_at: string;
      last_seen_at: string;
      expires_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id || r.token_hash.slice(0, 12),
      client: r.client,
      deviceLabel: r.device_label || (r.client === 'mcp' ? 'MCP Client' : r.client === 'electron' ? 'GateLoom Desktop' : 'Web Browser'),
      createdAt: r.created_at || r.last_seen_at,
      lastSeenAt: r.last_seen_at,
      expiresAt: r.expires_at,
      isCurrent: Boolean(currentHash && r.token_hash === currentHash),
    }));
  }

  revokeSessionById(userId: string, sessionId: string): boolean {
    if (!this.db || !sessionId.trim()) return false;
    const sid = sessionId.trim();
    const res = this.db.prepare('DELETE FROM sessions WHERE user_id = ? AND (id = ? OR substr(token_hash, 1, 12) = ?)').run(userId, sid, sid);
    return Number(res.changes ?? 0) > 0;
  }

  revokeSession(rawToken: string | undefined): void {
    if (!rawToken || !this.db) return;
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(rawToken));
  }

  revokeAllSessions(userId: string, options?: { keepMcp?: boolean }): number {
    if (!this.db) return 0;
    const res = options?.keepMcp
      ? this.db.prepare("DELETE FROM sessions WHERE user_id = ? AND client != 'mcp'").run(userId)
      : this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
    return Number(res.changes ?? 0);
  }

  countActiveSessions(userId: string): number {
    if (!this.db) return 0;
    const row = this.db
      .prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ? AND expires_at > ?')
      .get(userId, new Date().toISOString()) as { n: number } | undefined;
    return Number(row?.n ?? 0);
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
    this.db.prepare('DELETE FROM github_installations WHERE user_id = ?').run(userId);
    this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
    this.db.prepare('DELETE FROM users WHERE id = ?').run(userId);
  }

  linkGitHubInstallation(inst: { installationId: string; userId: string; accountLogin: string; accountType: string }): void {
    if (!this.db) return;
    this.db
      .prepare(
        `INSERT INTO github_installations (installation_id, user_id, account_login, account_type, created_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(installation_id) DO UPDATE SET
           user_id = excluded.user_id,
           account_login = excluded.account_login,
           account_type = excluded.account_type`,
      )
      .run(inst.installationId, inst.userId, inst.accountLogin, inst.accountType, new Date().toISOString());
  }

  listGitHubInstallations(userId: string): Array<{ installationId: string; accountLogin: string; accountType: string; createdAt: string }> {
    if (!this.db) return [];
    return this.db
      .prepare(
        `SELECT installation_id AS installationId, account_login AS accountLogin, account_type AS accountType, created_at AS createdAt
         FROM github_installations WHERE user_id = ? ORDER BY created_at DESC`,
      )
      .all(userId) as unknown as Array<{ installationId: string; accountLogin: string; accountType: string; createdAt: string }>;
  }

  saveCachedGitHubRepos(installationId: string, reposJson: string): string {
    const syncedAt = new Date().toISOString();
    if (!this.db) return syncedAt;
    this.db
      .prepare('UPDATE github_installations SET cached_repos_json = ?, repos_synced_at = ? WHERE installation_id = ?')
      .run(reposJson, syncedAt, installationId);
    return syncedAt;
  }

  getCachedGitHubRepos(installationId: string): { reposJson: string | null; syncedAt: string | null } {
    if (!this.db) return { reposJson: null, syncedAt: null };
    const row = this.db
      .prepare('SELECT cached_repos_json AS reposJson, repos_synced_at AS syncedAt FROM github_installations WHERE installation_id = ?')
      .get(installationId) as { reposJson: string | null; syncedAt: string | null } | undefined;
    return row ?? { reposJson: null, syncedAt: null };
  }

  removeGitHubInstallation(userId: string, installationId: string): boolean {
    if (!this.db) return false;
    const res = this.db
      .prepare('DELETE FROM github_installations WHERE user_id = ? AND installation_id = ?')
      .run(userId, installationId);
    return Number(res.changes) > 0;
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

  setRole(userId: string, role: UserRole): boolean {
    if (!this.db) return false;
    const res = this.db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, userId);
    return Number(res.changes) > 0;
  }

  adminRemoveInstallation(installationId: string): boolean {
    if (!this.db) return false;
    const res = this.db.prepare('DELETE FROM github_installations WHERE installation_id = ?').run(installationId);
    return Number(res.changes) > 0;
  }

  listAuditEvents(limit = 500): AuditEventRow[] {
    if (!this.db) return [];
    const safeLimit = Math.min(2000, Math.max(1, Math.floor(limit)));
    return this.db
      .prepare('SELECT id, user_id AS userId, action, request_id AS requestId, ts FROM audit_events ORDER BY id DESC LIMIT ?')
      .all(safeLimit) as unknown as AuditEventRow[];
  }

  adminOverview() {
    if (!this.db) {
      return {
        users: [],
        installations: [],
        activeSessions: 0,
        suspendedUsers: 0,
        totalScans: 0,
        totalStorageBytes: 0,
        totalInstallations: 0,
        recentEvents: [] as AuditEventRow[],
        totalUsers: 0,
      };
    }
    const nowIso = new Date().toISOString();
    const hasScansTable = Boolean(
      this.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'scans'").get(),
    );
    const scanCols = hasScansTable
      ? `(SELECT COUNT(*) FROM scans sc WHERE sc.tenant_id = u.id) AS scanCount,
         (SELECT COALESCE(SUM(LENGTH(sc.payload)), 0) FROM scans sc WHERE sc.tenant_id = u.id) AS storageBytes,`
      : `0 AS scanCount,
         0 AS storageBytes,`;
    const users = this.db
      .prepare(
        `SELECT u.id, u.login, u.display_name AS displayName, u.email, u.avatar_url AS avatarUrl,
                u.role, u.plan, u.suspended, u.created_at AS createdAt, u.last_login_at AS lastLoginAt,
                ${scanCols}
                (SELECT COUNT(*) FROM sessions se WHERE se.user_id = u.id AND se.expires_at > ?) AS activeSessions,
                (SELECT COUNT(*) FROM github_installations gi WHERE gi.user_id = u.id) AS installationCount
         FROM users u ORDER BY u.last_login_at DESC LIMIT 200`,
      )
      .all(nowIso) as Array<Record<string, unknown>>;
    const installations = this.db
      .prepare(
        `SELECT gi.installation_id AS installationId, gi.user_id AS userId,
                u.login AS ownerLogin, gi.account_login AS accountLogin,
                gi.account_type AS accountType, gi.created_at AS createdAt
         FROM github_installations gi
         LEFT JOIN users u ON u.id = gi.user_id
         ORDER BY gi.created_at DESC LIMIT 200`,
      )
      .all() as Array<Record<string, unknown>>;
    const sessRow = this.db
      .prepare('SELECT COUNT(*) AS n FROM sessions WHERE expires_at > ?')
      .get(nowIso) as { n: number } | undefined;
    const recentEvents = this.listAuditEvents(150);
    const normalized = users.map((u) => ({
      ...u,
      suspended: Boolean(u.suspended),
      scanCount: Number(u.scanCount ?? 0),
      storageBytes: Number(u.storageBytes ?? 0),
      activeSessions: Number(u.activeSessions ?? 0),
      installationCount: Number(u.installationCount ?? 0),
    }));
    const scanTotals = hasScansTable
      ? (this.db
          .prepare('SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(payload)), 0) AS bytes FROM scans')
          .get() as { n: number; bytes: number } | undefined)
      : undefined;
    return {
      totalUsers: normalized.length,
      suspendedUsers: normalized.filter((u) => u.suspended).length,
      activeSessions: Number(sessRow?.n ?? 0),
      totalScans: Number(scanTotals?.n ?? 0),
      totalStorageBytes: Number(scanTotals?.bytes ?? 0),
      totalInstallations: installations.length,
      users: normalized,
      installations,
      recentEvents,
    };
  }
}
