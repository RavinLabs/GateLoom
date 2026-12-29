/* Lightweight per-tenant monthly scan & LLM token quota tracker keyed by plan (free | pro | team). */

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
  const cur = buckets.get(bucketKey(tenantId, month)) ?? { scans: 0, tokens: 0 };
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
  const key = bucketKey(tenantId, month);
  const q = getPlanQuota(plan);
  const cur = buckets.get(key) ?? { scans: 0, tokens: 0 };
  if (cur.scans >= q.scansPerMonth) {
    return { allowed: false, snapshot: getQuotaSnapshot(tenantId, plan) };
  }
  cur.scans += 1;
  buckets.set(key, cur);
  return { allowed: true, snapshot: getQuotaSnapshot(tenantId, plan) };
}

export function recordTokenUsage(tenantId: string, tokens: number): void {
  if (!Number.isFinite(tokens) || tokens <= 0) return;
  const key = bucketKey(tenantId);
  const cur = buckets.get(key) ?? { scans: 0, tokens: 0 };
  cur.tokens += Math.floor(tokens);
  buckets.set(key, cur);
}

export function resetQuotaBuckets(): void {
  buckets.clear();
}
