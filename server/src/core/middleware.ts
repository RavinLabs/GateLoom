import crypto from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';

const REQUEST_ID_RE = /^[\w.-]{1,64}$/;
const LOOPBACK_HOST_RE = /^(localhost|127\.0\.0\.1|\[::1\])$/;
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function parseAllowedOrigins(raw = process.env.GATELOOM_ALLOWED_ORIGINS ?? ''): Set<string> {
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().replace(/\/$/, ''))
      .filter(Boolean),
  );
}

/** Returns true for missing Origin (CLI/MCP), loopback hosts, or explicit allowlisted origins. */
export function isAllowedOrigin(origin: string | undefined, extraAllowed = parseAllowedOrigins()): boolean {
  if (!origin) return true;
  const normalized = origin.trim().replace(/\/$/, '');
  if (extraAllowed.has(normalized)) return true;
  try {
    const url = new URL(normalized);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    return LOOPBACK_HOST_RE.test(url.hostname);
  } catch {
    return false;
  }
}

export function resolveRequestId(headerValue: string | undefined): string {
  if (typeof headerValue === 'string' && REQUEST_ID_RE.test(headerValue.trim())) {
    return headerValue.trim();
  }
  return crypto.randomUUID();
}

export function formatRequestLog(entry: {
  requestId: string;
  method: string;
  path: string;
  status: number;
  durationMs: number;
  ts?: string;
}): string {
  const level = entry.status >= 500 ? 'error' : entry.status >= 400 ? 'warn' : 'info';
  return JSON.stringify({
    ts: entry.ts ?? new Date().toISOString(),
    level,
    requestId: entry.requestId,
    method: entry.method,
    path: entry.path,
    status: entry.status,
    durationMs: entry.durationMs,
  });
}

export function createRequestIdMiddleware(): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const requestId = resolveRequestId(req.header('x-request-id'));
    res.locals.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    next();
  };
}

const SENSITIVE_NO_STORE_PREFIXES = ['/api/auth/', '/api/admin/', '/api/github-app/', '/api/usage', '/api/scans'];

export function createSecurityHeadersMiddleware(): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    const isHttps = req.secure || req.header('x-forwarded-proto') === 'https';
    if (isHttps) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    if (SENSITIVE_NO_STORE_PREFIXES.some((p) => req.path.startsWith(p))) {
      res.setHeader('Cache-Control', 'no-store, private');
      res.setHeader('Pragma', 'no-cache');
    }
    next();
  };
}

export function createStructuredLoggerMiddleware(): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const start = Date.now();
    res.on('finish', () => {
      if (process.env.GATELOOM_LOG_REQUESTS === '0' || process.env.NODE_ENV === 'test') return;
      if (process.env.NODE_TEST_CONTEXT && process.env.GATELOOM_LOG_REQUESTS !== '1') return;
      const line = formatRequestLog({
        requestId: String(res.locals.requestId ?? ''),
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs: Date.now() - start,
      });
      process.stdout.write(line + '\n');
    });
    next();
  };
}

export function createOriginGuardMiddleware(): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!MUTATING_METHODS.has(req.method) || !req.path.startsWith('/api/')) {
      next();
      return;
    }
    const origin = req.header('origin');
    if (isAllowedOrigin(origin)) {
      next();
      return;
    }
    res.status(403).json({
      error: 'Cross-origin mutating request blocked',
      requestId: res.locals.requestId,
    });
  };
}

export interface RateLimiterOptions {
  limit?: number;
  windowMs?: number;
  match?: (req: Request) => boolean;
}

export function createRateLimiterMiddleware(options: RateLimiterOptions = {}): RequestHandler {
  const windowMs = options.windowMs ?? 60_000;
  const buckets = new Map<string, { count: number; resetAt: number }>();

  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.path.startsWith('/api/') || req.path === '/api/health' || req.path === '/api/events') {
      next();
      return;
    }
    if (options.match && !options.match(req)) {
      next();
      return;
    }
    const envLimit = Number(process.env.GATELOOM_RATE_LIMIT_PER_MIN ?? '');
    const limit =
      options.limit ?? (Number.isFinite(envLimit) && envLimit > 0 ? Math.floor(envLimit) : 240);
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    let entry = buckets.get(key);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(key, entry);
      if (buckets.size > 1000) {
        for (const [k, v] of buckets) {
          if (now >= v.resetAt) buckets.delete(k);
        }
      }
    }
    entry.count += 1;
    const remaining = Math.max(0, limit - entry.count);
    res.setHeader('X-RateLimit-Limit', String(limit));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    if (entry.count > limit) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Rate limit exceeded. Please retry shortly.',
        retryAfterSec,
        requestId: res.locals.requestId,
      });
      return;
    }
    next();
  };
}
