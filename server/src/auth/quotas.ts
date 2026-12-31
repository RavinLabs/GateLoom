/* Lightweight per-tenant monthly scan & LLM token quota tracker keyed by plan (free | pro | team).
 * Persists counters to SQLite (`monthly_usage` table in `gateloom.db`) so container restarts
 * never reset a tenant's monthly usage; falls back gracefully to memory if SQLite is unavailable. */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export interface PlanQuota {
  scansPerMonth: number;
  tokensPerMonth: number;
}

export interface QuotaUsageSnapshot {
  tenantId: string;
  month: string;
  plan: string;
  scansUsed: number;
  scansLimit: number;
  tokensUsed: number;
  tokensLimit: number;
}

const PLAN_QUOTAS: Record<string, PlanQuota> = {
  free: { scansPerMonth: 60, tokensPerMonth: 200_000 },
  pro: { scansPerMonth: 500, tokensPerMonth: 2_000_000 },
  team: { scansPerMonth: 5_000, tokensPerMonth: 20_000_000 },
};

const buckets = new Map<string, { scans: number; tokens: number }>();
let quotaDb: DatabaseSync | null = null;
let quotaDbPath = '';

function getQuotaDb(): DatabaseSync | null {
  const dataDir = path.resolve(process.env.GATELOOM_DATA_DIR || path.join(process.cwd(), 'data'));
  const targetPath = path.join(dataDir, 'gateloom.db');
  if (quotaDb && quotaDbPath === targetPath) return quotaDb;
  try {
    fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    const db = new DatabaseSync(targetPath);
    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS monthly_usage (
        tenant_id TEXT NOT NULL,
        month TEXT NOT NULL,
        scans INTEGER NOT NULL DEFAULT 0,
        tokens INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (tenant_id, month)
      );
    `);
    try {
      fs.chmodSync(targetPath, 0o600);
    } catch {
      // Ignore on non-POSIX filesystems
    }
    quotaDb = db;
    quotaDbPath = targetPath;
    return db;
  } catch {
    return null;
  }
}

function readUsage(tenantId: string, month: string): { scans: number; tokens: number } {
  const db = getQuotaDb();
  if (db) {
    try {
      const row = db
        .prepare('SELECT scans, tokens FROM monthly_usage WHERE tenant_id = ? AND month = ?')
        .get(tenantId, month) as { scans: number; tokens: number } | undefined;
      if (row) return { scans: Number(row.scans) || 0, tokens: Number(row.tokens) || 0 };
      return { scans: 0, tokens: 0 };
    } catch {
      // fall through to memory cache
    }
  }
  return buckets.get(bucketKey(tenantId, month)) ?? { scans: 0, tokens: 0 };
}

function writeUsage(tenantId: string, month: string, scans: number, tokens: number): void {
  const db = getQuotaDb();
  if (db) {
    try {
      db.prepare(
        `INSERT INTO monthly_usage (tenant_id, month, scans, tokens) VALUES (?, ?, ?, ?)
         ON CONFLICT(tenant_id, month) DO UPDATE SET scans = excluded.scans, tokens = excluded.tokens`,
      ).run(tenantId, month, scans, tokens);
      return;
    } catch {
      // fall through to memory cache
    }
  }
  buckets.set(bucketKey(tenantId, month), { scans, tokens });
}

function currentMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

function bucketKey(tenantId: string, month = currentMonth()): string {
  return `${tenantId}:${month}`;
}

export function getPlanQuota(plan = 'free'): PlanQuota {
  return PLAN_QUOTAS[plan] ?? PLAN_QUOTAS.free;
}

export function getQuotaSnapshot(tenantId: string, plan = 'free'): QuotaUsageSnapshot {
  const month = currentMonth();
  const q = getPlanQuota(plan);
  const cur = readUsage(tenantId, month);
  return {
    tenantId,
    month,
    plan,
    scansUsed: cur.scans,
    scansLimit: q.scansPerMonth,
    tokensUsed: cur.tokens,
    tokensLimit: q.tokensPerMonth,
  };
}

export function checkAndConsumeScanQuota(
  tenantId: string,
  plan = 'free',
): { allowed: boolean; snapshot: QuotaUsageSnapshot } {
  const month = currentMonth();
  const q = getPlanQuota(plan);
  const cur = readUsage(tenantId, month);
  if (cur.scans >= q.scansPerMonth) {
    return { allowed: false, snapshot: getQuotaSnapshot(tenantId, plan) };
  }
  writeUsage(tenantId, month, cur.scans + 1, cur.tokens);
  return { allowed: true, snapshot: getQuotaSnapshot(tenantId, plan) };
}

export function recordTokenUsage(tenantId: string, tokens: number): void {
  if (!Number.isFinite(tokens) || tokens <= 0) return;
  const month = currentMonth();
  const cur = readUsage(tenantId, month);
  writeUsage(tenantId, month, cur.scans, cur.tokens + Math.floor(tokens));
}

export function resetQuotaBuckets(): void {
  buckets.clear();
  const db = getQuotaDb();
  if (db) {
    try {
      db.exec('DELETE FROM monthly_usage');
    } catch {
      // ignore
    }
  }
}
