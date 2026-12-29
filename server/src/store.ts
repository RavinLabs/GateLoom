import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { broadcastEvent } from './events.js';
import type { ScanRun } from './types.js';

const DATA_DIR = path.resolve(process.env.GATELOOM_DATA_DIR || path.join(process.cwd(), 'data'));
const DB_FILE = path.join(DATA_DIR, 'gateloom.db');
const LEGACY_RUNS_FILE = path.join(DATA_DIR, 'runs.json');
const MAX_STORED_RUNS = 30;
const TENANT_ID_RE = /^[\w.-]{1,64}$/;
export const DEFAULT_TENANT_ID = 'default';

export function planScanLimit(plan?: string): number {
  if (plan === 'team') return 1000;
  if (plan === 'pro') return 500;
  return MAX_STORED_RUNS;
}

/** Validates and normalizes an inbound tenant identifier (defaults to "default"). */
export function resolveTenantId(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_TENANT_ID;
  const trimmed = raw.trim();
  return TENANT_ID_RE.test(trimmed) ? trimmed : DEFAULT_TENANT_ID;
}

function toSummary(run: ScanRun) {
  return {
    id: run.id,
    sessionId: run.sessionId,
    conversationId: run.conversationId,
    sourceType: run.sourceType,
    sourceRef: run.sourceRef,
    llmMode: run.llmMode,
    createdAt: run.createdAt,
    summary: run.summary,
  };
}

/**
 * Multi-tenant persistent scan store backed by built-in Node SQLite (`node:sqlite`, zero native addons).
 * Automatically migrates legacy `runs.json` into `gateloom.db` on first startup.
 */
export class RunStore {
  private db: DatabaseSync | null = null;
  private memory: Array<{ tenantId: string; run: ScanRun }> = [];

  constructor() {
    this.init();
  }

  private init() {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
      const db = new DatabaseSync(DB_FILE);
      db.exec(`
        PRAGMA journal_mode = WAL;
        PRAGMA busy_timeout = 5000;
        CREATE TABLE IF NOT EXISTS scans (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL DEFAULT 'default',
          created_at TEXT NOT NULL,
          payload TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_scans_tenant_created
          ON scans (tenant_id, created_at DESC);
      `);
      try {
        fs.chmodSync(DB_FILE, 0o600);
      } catch {
        // Ignore on filesystems that do not support POSIX modes
      }
      this.db = db;
      this.migrateLegacyJson();
    } catch {
      this.db = null;
      this.loadLegacyIntoMemory();
    }
  }

  private readLegacyRuns(): ScanRun[] {
    try {
      if (!fs.existsSync(LEGACY_RUNS_FILE)) return [];
      const parsed = JSON.parse(fs.readFileSync(LEGACY_RUNS_FILE, 'utf8'));
      return Array.isArray(parsed) ? (parsed as ScanRun[]) : [];
    } catch {
      return [];
    }
  }

  private migrateLegacyJson() {
    if (!this.db) return;
    const countRow = this.db.prepare('SELECT COUNT(*) AS n FROM scans').get() as { n: number } | undefined;
    if ((countRow?.n ?? 0) > 0) return;
    const legacy = this.readLegacyRuns();
    if (legacy.length === 0) return;
    const insert = this.db.prepare(
      'INSERT OR IGNORE INTO scans (id, tenant_id, created_at, payload) VALUES (?, ?, ?, ?)',
    );
    for (const run of legacy.slice(0, MAX_STORED_RUNS)) {
      if (!run || typeof run.id !== 'string') continue;
      insert.run(run.id, DEFAULT_TENANT_ID, run.createdAt ?? new Date().toISOString(), JSON.stringify(run));
    }
  }

  private loadLegacyIntoMemory() {
    this.memory = this.readLegacyRuns()
      .filter((r) => r && typeof r.id === 'string')
      .slice(0, MAX_STORED_RUNS)
      .map((run) => ({ tenantId: DEFAULT_TENANT_ID, run }));
  }

  backend(): 'sqlite' | 'memory-fallback' {
    return this.db ? 'sqlite' : 'memory-fallback';
  }

  storageBytes(): number {
    try {
      let total = 0;
      if (fs.existsSync(DB_FILE)) total += fs.statSync(DB_FILE).size;
      const wal = `${DB_FILE}-wal`;
      if (fs.existsSync(wal)) total += fs.statSync(wal).size;
      return total;
    } catch {
      return 0;
    }
  }

  save(run: ScanRun, tenantId = DEFAULT_TENANT_ID, maxRuns = MAX_STORED_RUNS) {
    const tenant = resolveTenantId(tenantId);
    const cap = Number.isFinite(maxRuns) && maxRuns > 0 ? Math.floor(maxRuns) : MAX_STORED_RUNS;
    const createdAt = run.createdAt ?? new Date().toISOString();
    if (this.db) {
      this.db
        .prepare(
          'INSERT INTO scans (id, tenant_id, created_at, payload) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, created_at = excluded.created_at WHERE tenant_id = excluded.tenant_id',
        )
        .run(run.id, tenant, createdAt, JSON.stringify(run));
      this.db
        .prepare(
          `DELETE FROM scans WHERE tenant_id = ? AND id NOT IN (
            SELECT id FROM scans WHERE tenant_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?
          )`,
        )
        .run(tenant, tenant, cap);
    } else {
      this.memory = [{ tenantId: tenant, run }, ...this.memory.filter((x) => !(x.tenantId === tenant && x.run.id === run.id))];
      let count = 0;
      this.memory = this.memory.filter((x) => {
        if (x.tenantId !== tenant) return true;
        count += 1;
        return count <= cap;
      });
    }
    broadcastEvent('scan:saved', { ...toSummary(run), tenantId: tenant });
  }

  list(tenantId = DEFAULT_TENANT_ID) {
    const tenant = resolveTenantId(tenantId);
    if (this.db) {
      const rows = this.db
        .prepare('SELECT payload FROM scans WHERE tenant_id = ? ORDER BY created_at DESC, rowid DESC')
        .all(tenant) as Array<{ payload: string }>;
      return rows
        .map((row) => {
          try {
            return toSummary(JSON.parse(row.payload) as ScanRun);
          } catch {
            return null;
          }
        })
        .filter((item): item is ReturnType<typeof toSummary> => item !== null);
    }
    return this.memory.filter((x) => x.tenantId === tenant).map((x) => toSummary(x.run));
  }

  get(id: string, tenantId = DEFAULT_TENANT_ID): ScanRun | undefined {
    const tenant = resolveTenantId(tenantId);
    if (this.db) {
      const row = this.db
        .prepare('SELECT payload FROM scans WHERE id = ? AND tenant_id = ?')
        .get(id, tenant) as { payload: string } | undefined;
      if (!row) return undefined;
      try {
        return JSON.parse(row.payload) as ScanRun;
      } catch {
        return undefined;
      }
    }
    return this.memory.find((x) => x.tenantId === tenant && x.run.id === id)?.run;
  }

  remove(id: string, tenantId = DEFAULT_TENANT_ID): boolean {
    const tenant = resolveTenantId(tenantId);
    if (this.db) {
      const res = this.db.prepare('DELETE FROM scans WHERE id = ? AND tenant_id = ?').run(id, tenant);
      if (Number(res.changes) > 0) {
        broadcastEvent('scan:deleted', { id, tenantId: tenant });
        return true;
      }
      return false;
    }
    const before = this.memory.length;
    this.memory = this.memory.filter((x) => !(x.tenantId === tenant && x.run.id === id));
    if (this.memory.length !== before) {
      broadcastEvent('scan:deleted', { id, tenantId: tenant });
      return true;
    }
    return false;
  }

  clear(tenantId = DEFAULT_TENANT_ID): number {
    const tenant = resolveTenantId(tenantId);
    if (this.db) {
      const res = this.db.prepare('DELETE FROM scans WHERE tenant_id = ?').run(tenant);
      const removed = Number(res.changes);
      broadcastEvent('scans:cleared', { removed, tenantId: tenant });
      return removed;
    }
    const removed = this.memory.filter((x) => x.tenantId === tenant).length;
    this.memory = this.memory.filter((x) => x.tenantId !== tenant);
    broadcastEvent('scans:cleared', { removed, tenantId: tenant });
    return removed;
  }
}
