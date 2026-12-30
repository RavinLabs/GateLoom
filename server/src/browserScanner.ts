/* SSRF-safe Level 1 HTTP / Security Header Scanner + Level 2 browser flag status. */
import net from 'node:net';

export type HeaderCheckStatus = 'pass' | 'warn' | 'fail';

export interface HeaderCheckItem {
  id: string;
  label: string;
  status: HeaderCheckStatus;
  value: string | null;
  detail: string;
  remediation: string;
}

export interface BrowserHeaderScanReport {
  url: string;
  finalUrl: string;
  statusCode: number;
  durationMs: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  score: number;
  https: boolean;
  checks: HeaderCheckItem[];
  headers: Record<string, string>;
  cookies: string[];
  scannedAt: string;
  engine?: 'headers' | 'playwright';
  level2Attempted?: boolean;
  level2Note?: string;
  pageTitle?: string;
  consoleErrors?: string[];
  failedRequests?: string[];
  screenshotDataUrl?: string;
}

export function isPrivateOrBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    return true;
  }
  const ipVer = net.isIP(host);
  if (ipVer === 4) {
    const parts = host.split('.').map(Number);
    const [a, b] = parts;
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  if (ipVer === 6) {
    if (host === '::1' || host === '::' || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80:')) {
      return true;
    }
  }
  return false;
}

export function validatePublicHttpUrl(rawUrl: string): URL {
  const trimmed = rawUrl.trim();
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed);
  const normalized = hasScheme ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new Error('Enter a valid http:// or https:// URL.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are allowed.');
  }
  if (isPrivateOrBlockedHost(parsed.hostname)) {
    throw new Error('Scanning private, loopback, or link-local addresses is blocked for security (SSRF protection).');
  }
  return parsed;
}

function gradeFromScore(score: number): BrowserHeaderScanReport['grade'] {
  if (score >= 90) return 'A';
  if (score >= 75) return 'B';
  if (score >= 60) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}

export async function scanUrlSecurityHeaders(rawUrl: string): Promise<BrowserHeaderScanReport> {
  const target = validatePublicHttpUrl(rawUrl);
  const started = Date.now();
  const res = await fetch(target.toString(), {
    method: 'GET',
    redirect: 'follow',
    signal: AbortSignal.timeout(10_000),
    headers: { 'User-Agent': 'GateLoom-Header-Scanner/1.0' },
  });
  const finalParsed = new URL(res.url || target.toString());
  if (isPrivateOrBlockedHost(finalParsed.hostname)) {
    throw new Error('Redirect to a private/internal host was blocked (SSRF protection).');
  }
  const durationMs = Date.now() - started;
  const headers: Record<string, string> = {};
  res.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });
  const cookies = typeof (res.headers as { getSetCookie?: () => string[] }).getSetCookie === 'function'
    ? (res.headers as { getSetCookie: () => string[] }).getSetCookie()
    : headers['set-cookie']
      ? [headers['set-cookie']]
      : [];

  const https = finalParsed.protocol === 'https:';
  const hsts = headers['strict-transport-security'] ?? null;
  const csp = headers['content-security-policy'] ?? null;
  const xfo = headers['x-frame-options'] ?? null;
  const xcto = headers['x-content-type-options'] ?? null;
  const refPol = headers['referrer-policy'] ?? null;
  const cors = headers['access-control-allow-origin'] ?? null;
  const corsCreds = headers['access-control-allow-credentials'] ?? null;

  const checks: HeaderCheckItem[] = [
    {
      id: 'https',
      label: 'HTTPS / TLS',
      status: https ? 'pass' : 'fail',
      value: finalParsed.protocol.replace(':', '').toUpperCase(),
      detail: https ? 'Connection uses encrypted HTTPS.' : 'Endpoint served over unencrypted HTTP.',
      remediation: 'Redirect all HTTP traffic to HTTPS and terminate TLS 1.2+.',
    },
    {
      id: 'hsts',
      label: 'Strict-Transport-Security (HSTS)',
      status: hsts ? 'pass' : 'warn',
      value: hsts,
      detail: hsts ? 'HSTS header enforces HTTPS in browsers.' : 'Missing HSTS header.',
      remediation: 'Set Strict-Transport-Security: max-age=31536000; includeSubDomains.',
    },
    {
      id: 'csp',
      label: 'Content-Security-Policy (CSP)',
      status: csp ? 'pass' : 'warn',
      value: csp ? (csp.length > 90 ? `${csp.slice(0, 90)}…` : csp) : null,
      detail: csp ? 'CSP restricts script/frame/resource origins.' : 'Missing CSP header increases XSS exposure.',
      remediation: "Define a strict Content-Security-Policy starting with default-src 'self'.",
    },
    {
      id: 'xfo',
      label: 'Clickjacking Protection (X-Frame-Options)',
      status: xfo || (csp && /frame-ancestors/i.test(csp)) ? 'pass' : 'warn',
      value: xfo ?? (csp && /frame-ancestors/i.test(csp) ? 'CSP frame-ancestors' : null),
      detail: xfo ? 'Framing restricted via X-Frame-Options.' : 'No X-Frame-Options or CSP frame-ancestors found.',
      remediation: 'Add X-Frame-Options: DENY (or SAMEORIGIN) / CSP frame-ancestors.',
    },
    {
      id: 'xcto',
      label: 'MIME Sniffing Protection',
      status: xcto?.toLowerCase() === 'nosniff' ? 'pass' : 'warn',
      value: xcto,
      detail: xcto?.toLowerCase() === 'nosniff' ? 'X-Content-Type-Options: nosniff enabled.' : 'Missing nosniff header.',
      remediation: 'Set X-Content-Type-Options: nosniff.',
    },
    {
      id: 'referrer',
      label: 'Referrer-Policy',
      status: refPol ? 'pass' : 'warn',
      value: refPol,
      detail: refPol ? `Referrer-Policy set to ${refPol}.` : 'Missing Referrer-Policy header.',
      remediation: 'Set Referrer-Policy: strict-origin-when-cross-origin.',
    },
    {
      id: 'cors',
      label: 'CORS Policy',
      status: cors === '*' && corsCreds?.toLowerCase() === 'true' ? 'fail' : cors === '*' ? 'warn' : 'pass',
      value: cors ? `${cors}${corsCreds ? ` (credentials: ${corsCreds})` : ''}` : 'restricted (default)',
      detail:
        cors === '*' && corsCreds?.toLowerCase() === 'true'
          ? 'Wildcard CORS combined with credentials enabled.'
          : cors === '*'
            ? 'Wildcard Access-Control-Allow-Origin: * returned.'
            : 'CORS origin is not wildcarded.',
      remediation: 'Restrict Access-Control-Allow-Origin to explicit trusted domains.',
    },
    {
      id: 'cookies',
      label: 'Cookie Security Flags',
      status:
        cookies.length === 0
          ? 'pass'
          : cookies.every((c) => /httponly/i.test(c) && /secure/i.test(c))
            ? 'pass'
            : 'warn',
      value: cookies.length === 0 ? 'no Set-Cookie headers' : `${cookies.length} cookie(s) inspected`,
      detail:
        cookies.length === 0
          ? 'No cookies set on initial response.'
          : cookies.every((c) => /httponly/i.test(c) && /secure/i.test(c))
            ? 'All response cookies set HttpOnly and Secure.'
            : 'One or more cookies are missing HttpOnly or Secure flags.',
      remediation: 'Add HttpOnly; Secure; SameSite=Lax to session/auth cookies.',
    },
  ];

  const weights = { pass: 1, warn: 0.5, fail: 0 };
  const rawScore = checks.reduce((sum, c) => sum + weights[c.status], 0) / checks.length;
  const score = Math.round(rawScore * 100);

  return {
    url: target.toString(),
    finalUrl: res.url || target.toString(),
    statusCode: res.status,
    durationMs,
    grade: gradeFromScore(score),
    score,
    https,
    checks,
    headers,
    cookies,
    scannedAt: new Date().toISOString(),
    engine: 'headers',
  };
}

interface PlaywrightBrowserLike {
  newContext(opts: { viewport: { width: number; height: number } }): Promise<{
    newPage(): Promise<{
      on(ev: string, fn: (...args: unknown[]) => void): void;
      goto(url: string, opts: { waitUntil: string; timeout: number }): Promise<unknown>;
      title(): Promise<string>;
      screenshot(opts: { type: 'png'; fullPage: false }): Promise<Buffer>;
    }>;
    close(): Promise<void>;
  }>;
  close(): Promise<void>;
}

/**
 * Runs Level 1 SSRF-safe header auditing and, when Level 2 is enabled AND optional
 * `playwright` Chromium runtime is installed on this host, attaches real console errors,
 * failed network requests, page title, and a viewport PNG screenshot.
 */
export async function scanUrlWithOptionalPlaywright(
  rawUrl: string,
  level2Enabled: boolean,
  options?: { includeScreenshot?: boolean },
): Promise<BrowserHeaderScanReport> {
  const includeScreenshot = options?.includeScreenshot ?? true;
  const base = await scanUrlSecurityHeaders(rawUrl);
  if (!level2Enabled) return base;

  const target = validatePublicHttpUrl(base.finalUrl);
  try {
    const modName = 'playwright';
    const pw = (await import(modName)) as { chromium?: { launch(opts: { headless: boolean; timeout: number }): Promise<PlaywrightBrowserLike> } };
    if (!pw.chromium) {
      return {
        ...base,
        engine: 'headers',
        level2Attempted: true,
        level2Note: 'Playwright package found without Chromium launcher — returned Level 1 header audit.',
      };
    }
    const browser = await pw.chromium.launch({ headless: true, timeout: 15_000 });
    try {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      try {
        const page = await ctx.newPage();
        const consoleErrors: string[] = [];
        const failedRequests: string[] = [];
        page.on('console', (msg: unknown) => {
          const m = msg as { type?: () => string; text?: () => string };
          if (m.type?.() === 'error' && consoleErrors.length < 20) consoleErrors.push(m.text?.() ?? 'console error');
        });
        page.on('requestfailed', (req: unknown) => {
          const r = req as { url?: () => string; failure?: () => { errorText?: string } | null };
          if (failedRequests.length < 20) {
            failedRequests.push(`${r.url?.() ?? 'request'} (${r.failure?.()?.errorText ?? 'failed'})`);
          }
        });
        await page.goto(target.toString(), { waitUntil: 'domcontentloaded', timeout: 15_000 });
        const pageTitle = await page.title().catch(() => '');
        const png = includeScreenshot ? await page.screenshot({ type: 'png', fullPage: false }) : null;
        return {
          ...base,
          engine: 'playwright',
          level2Attempted: true,
          pageTitle,
          consoleErrors,
          failedRequests,
          ...(png ? { screenshotDataUrl: `data:image/png;base64,${png.toString('base64')}` } : {}),
        };
      } finally {
        await ctx.close();
      }
    } finally {
      await browser.close();
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'unavailable';
    const missing = /cannot find package|cannot find module|ERR_MODULE_NOT_FOUND|executable doesn't exist/i.test(msg);
    return {
      ...base,
      engine: 'headers',
      level2Attempted: true,
      level2Note: missing
        ? 'Playwright Chromium runtime is not installed on this host — showing Level 1 SSRF-safe header audit.'
        : `Level 2 browser check fell back to Level 1 header audit: ${msg}`,
    };
  }
}
