import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import {
  isAdminAuthConfigured,
  isConfiguredAdminEmail,
  verifyPasswordScrypt,
  verifyTotpStep,
} from '../auth/authCrypto.js';
import { AuthDb, type AuthUser, type ClientKind } from '../auth/authDb.js';
import { findUserAppInstallations, getGitHubAppConfig } from '../github/githubApp.js';
import type { RunStore } from '../core/store.js';

const SESSION_COOKIE = 'gl_session';
const HOST_SESSION_COOKIE = '__Host-gl_session';
const STATE_TTL_MS = 1000 * 60 * 10;
const ADMIN_MAX_FAILS = 5;
const ADMIN_LOCKOUT_MS = 1000 * 60 * 15;

function parseDeviceLabel(req: Request, client: ClientKind): string {
  if (client === 'mcp') return 'MCP Client';
  if (client === 'electron') return 'GateLoom Desktop';
  const ua = (req.header('user-agent') ?? '').slice(0, 240);
  if (!ua) return 'Web Browser';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Browser';
  const os = /Windows/i.test(ua)
    ? 'Windows'
    : /Mac OS X|Macintosh/i.test(ua)
      ? 'macOS'
      : /Linux/i.test(ua)
        ? 'Linux'
        : /Android/i.test(ua)
          ? 'Android'
          : /iPhone|iPad/i.test(ua)
            ? 'iOS'
            : 'Device';
  return `${browser} on ${os}`;
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

export function extractSessionToken(req: Request): string | undefined {
  const auth = req.header('authorization');
  if (auth && auth.toLowerCase().startsWith('bearer ')) {
    const t = auth.slice(7).trim();
    if (t) return t;
  }
  const cookies = parseCookies(req.header('cookie'));
  return cookies[HOST_SESSION_COOKIE] || cookies[SESSION_COOKIE] || undefined;
}

export function isAuthRequired(): boolean {
  return process.env.GATELOOM_REQUIRE_AUTH === '1';
}

export function isOAuthConfigured(): boolean {
  return Boolean(process.env.GITHUB_OAUTH_CLIENT_ID && process.env.GITHUB_OAUTH_CLIENT_SECRET);
}

/**
 * Registers GitHub OAuth, session inspection, account deletion, and Super Admin overview routes.
 * Raw GitHub OAuth access tokens are discarded immediately after fetching user profile metadata.
 */
function isValidCliCallback(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const u = new URL(raw);
    const port = Number(u.port);
    return u.protocol === 'http:' && u.hostname === '127.0.0.1' && Number.isInteger(port) && port >= 1 && port <= 65535 && u.pathname === '/callback';
  } catch {
    return false;
  }
}

export function registerAuthRoutes(app: Express, authDb: AuthDb, store: RunStore) {
  const pendingStates = new Map<string, { client: ClientKind; cliCallback?: string; expiresAt: number }>();
  const adminFailures = new Map<string, { count: number; lockedUntil: number }>();
  let lastAdminTotpStep: number | undefined;
  let globalAdminFailCount = 0;
  let globalAdminLockedUntil = 0;

  function pruneMap<K, V extends { expiresAt?: number; lockedUntil?: number }>(map: Map<K, V>, maxEntries = 2000) {
    const now = Date.now();
    if (map.size > maxEntries) {
      for (const [k, v] of map) {
        const exp = v.expiresAt ?? v.lockedUntil ?? 0;
        if (exp > 0 && exp <= now) map.delete(k);
      }
      if (map.size > maxEntries) {
        const oldest = map.keys().next().value;
        if (oldest !== undefined) map.delete(oldest);
      }
    }
  }

  function isHttpsRequest(req: Request): boolean {
    return req.secure || req.header('x-forwarded-proto') === 'https';
  }

  function setSessionCookie(req: Request, res: { setHeader: (name: string, val: string) => void }, rawToken: string) {
    const isSecureProd = process.env.NODE_ENV === 'production' && isHttpsRequest(req);
    const cookieName = isSecureProd ? HOST_SESSION_COOKIE : SESSION_COOKIE;
    const secureFlag = isSecureProd ? '; Secure' : '';
    res.setHeader(
      'Set-Cookie',
      `${cookieName}=${encodeURIComponent(rawToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 14}${secureFlag}`,
    );
  }

  function clearSessionCookie(req: Request, res: { setHeader: (name: string, val: string | string[]) => void }) {
    const isSecureProd = process.env.NODE_ENV === 'production' && isHttpsRequest(req);
    const secureFlag = isSecureProd ? '; Secure' : '';
    const cookies = [`${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag}`];
    if (isSecureProd) {
      cookies.push(`${HOST_SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Secure`);
    }
    res.setHeader('Set-Cookie', cookies);
  }

  app.get('/api/auth/config', (_req, res) => {
    res.json({
      oauthConfigured: isOAuthConfigured(),
      authRequired: isAuthRequired(),
      mode: isAuthRequired() ? 'saas' : 'local-or-demo',
    });
  });

  // Secret server-side admin door: users sign in exclusively with GitHub OAuth.
  // If the submitted nickname/code matches ADMIN_EMAIL in constant time, opens password + TOTP.
  app.post('/api/auth/email/start', (req, res) => {
    const rawIdentifier = typeof (req.body as { email?: unknown })?.email === 'string'
      ? (req.body as { email: string }).email.trim()
      : '';
    if (!rawIdentifier) {
      res.status(400).json({ error: 'Use Continue with GitHub to sign in.' });
      return;
    }
    if (isAdminAuthConfigured() && isConfiguredAdminEmail(rawIdentifier)) {
      res.json({ ok: true, step: 'admin' });
      return;
    }
    res.status(400).json({ error: 'Use Continue with GitHub to sign in.' });
  });

  app.post('/api/auth/admin/verify', (req, res) => {
    pruneMap(adminFailures);
    const now = Date.now();
    if (globalAdminLockedUntil > now) {
      res.status(429).json({ error: 'Too many failed attempts. Try again later.' });
      return;
    }
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const failState = adminFailures.get(ip);
    if (failState && failState.lockedUntil > now) {
      res.status(429).json({ error: 'Too many failed attempts. Try again later.' });
      return;
    }
    if (!isAdminAuthConfigured()) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    const body = (req.body ?? {}) as { email?: unknown; password?: unknown; totpCode?: unknown; client?: unknown };
    const rawEmail = typeof body.email === 'string' ? body.email : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const totpCode = typeof body.totpCode === 'string' ? body.totpCode.replace(/\s+/g, '') : '';
    const client: ClientKind = body.client === 'electron' ? 'electron' : 'web';

    const emailOk = Boolean(rawEmail.trim()) && isConfiguredAdminEmail(rawEmail);
    const passwordOk = verifyPasswordScrypt(password, process.env.ADMIN_PASSWORD_HASH ?? '');
    const matchedStep = verifyTotpStep(process.env.ADMIN_TOTP_SECRET ?? '', totpCode, now, 1, lastAdminTotpStep);
    const totpOk = matchedStep !== null;

    if (!emailOk || !passwordOk || !totpOk) {
      const nextCount = (failState?.count ?? 0) + 1;
      adminFailures.set(ip, {
        count: nextCount >= ADMIN_MAX_FAILS ? 0 : nextCount,
        lockedUntil: nextCount >= ADMIN_MAX_FAILS ? now + ADMIN_LOCKOUT_MS : 0,
      });
      globalAdminFailCount += 1;
      if (globalAdminFailCount >= ADMIN_MAX_FAILS * 4) {
        globalAdminFailCount = 0;
        globalAdminLockedUntil = now + ADMIN_LOCKOUT_MS;
      }
      authDb.logEvent('admin_login_failed', null, String(res.locals.requestId ?? ''));
      res.status(401).json({ error: 'Invalid credentials or authenticator code.' });
      return;
    }

    lastAdminTotpStep = matchedStep;
    globalAdminFailCount = 0;
    adminFailures.delete(ip);
    const user = authDb.upsertEmailUser(rawEmail.trim().toLowerCase(), 'super_admin');
    const { rawToken } = authDb.createSession(user.id, client, parseDeviceLabel(req, client));
    authDb.logEvent('admin_login', user.id, String(res.locals.requestId ?? ''));
    setSessionCookie(req, res, rawToken);
    res.json({ ok: true, token: rawToken, user });
  });

  app.get('/api/auth/me', (req, res) => {
    const token = extractSessionToken(req);
    const meta = authDb.verifySessionWithMeta(token);
    if (meta && token && meta.renewed) {
      setSessionCookie(req, res, token);
    }
    const user: AuthUser | null = meta?.user ?? null;
    const activeSessions = user ? authDb.countActiveSessions(user.id) : 0;
    res.json({ authenticated: Boolean(user), user, activeSessions, sessionRenewed: Boolean(meta?.renewed) });
  });

  app.get('/api/auth/sessions', (req, res) => {
    const token = extractSessionToken(req);
    const user = authDb.verifySession(token);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    res.json({ sessions: authDb.listActiveSessions(user.id, token) });
  });

  app.delete('/api/auth/sessions/:id', (req, res) => {
    const token = extractSessionToken(req);
    const user = authDb.verifySession(token);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const ok = authDb.revokeSessionById(user.id, req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    authDb.logEvent('session_revoked', user.id, String(res.locals.requestId ?? ''));
    res.json({ ok: true, id: req.params.id });
  });

  app.get('/api/auth/github/start', (req, res) => {
    if (!isOAuthConfigured()) {
      res.status(503).json({
        error: 'GitHub OAuth is not configured on this server. Set GITHUB_OAUTH_CLIENT_ID and GITHUB_OAUTH_CLIENT_SECRET.',
      });
      return;
    }
    pruneMap(pendingStates);
    const isCli = req.query.client === 'cli';
    const cliCallback = isCli && isValidCliCallback(req.query.cli_callback) ? req.query.cli_callback : undefined;
    if (isCli && !cliCallback) {
      res.status(400).json({ error: 'Invalid cli_callback URL (must be http://127.0.0.1:<port>/callback).' });
      return;
    }
    const client: ClientKind = req.query.client === 'electron' ? 'electron' : 'web';
    const state = crypto.randomBytes(20).toString('base64url');
    pendingStates.set(state, { client, cliCallback, expiresAt: Date.now() + STATE_TTL_MS });
    const redirectUri =
      process.env.GITHUB_OAUTH_CALLBACK_URL ||
      `${req.protocol}://${req.get('host')}/api/auth/github/callback`;
    const params = new URLSearchParams({
      client_id: process.env.GITHUB_OAUTH_CLIENT_ID ?? '',
      redirect_uri: redirectUri,
      scope: 'read:user user:email',
      state,
    });
    res.redirect(302, `https://github.com/login/oauth/authorize?${params.toString()}`);
  });

  app.get('/api/auth/github/callback', async (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const entry = pendingStates.get(state);
    pendingStates.delete(state);
    if (!code || !entry || entry.expiresAt <= Date.now()) {
      res.status(400).send('Invalid or expired OAuth state. Please try signing in again.');
      return;
    }
    try {
      const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: process.env.GITHUB_OAUTH_CLIENT_ID,
          client_secret: process.env.GITHUB_OAUTH_CLIENT_SECRET,
          code,
        }),
      });
      const tokenData = (await tokenRes.json()) as { access_token?: string };
      if (!tokenData.access_token) {
        res.status(401).send('GitHub OAuth token exchange failed.');
        return;
      }
      const userRes = await fetch('https://api.github.com/user', {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'GateLoom-OAuth',
        },
      });
      if (!userRes.ok) {
        res.status(401).send('Could not fetch GitHub profile.');
        return;
      }
      const ghUser = (await userRes.json()) as {
        id: number;
        login: string;
        name?: string | null;
        email?: string | null;
        avatar_url?: string;
      };
      let primaryEmail = ghUser.email ?? '';
      if (!primaryEmail) {
        try {
          const emailRes = await fetch('https://api.github.com/user/emails', {
            headers: {
              Authorization: `Bearer ${tokenData.access_token}`,
              Accept: 'application/vnd.github+json',
              'User-Agent': 'GateLoom-OAuth',
            },
          });
          if (emailRes.ok) {
            const emails = (await emailRes.json()) as Array<{ email: string; primary?: boolean; verified?: boolean }>;
            primaryEmail =
              emails.find((e) => e.primary && e.verified)?.email ??
              emails.find((e) => e.verified)?.email ??
              '';
          }
        } catch {
          // optional email lookup failed
        }
      }
      // Note: tokenData.access_token is intentionally discarded here and never persisted.
      const user = authDb.upsertGitHubUser({
        id: String(ghUser.id),
        login: ghUser.login,
        displayName: ghUser.name ?? '',
        email: primaryEmail,
        avatarUrl: ghUser.avatar_url ?? '',
      });
      // Auto-link any existing GitHub App installation owned by this exact GitHub user.
      void findUserAppInstallations(user.login)
        .then((matches) => {
          for (const inst of matches) {
            authDb.linkGitHubInstallation({
              installationId: inst.installationId,
              userId: user.id,
              accountLogin: inst.accountLogin,
              accountType: inst.accountType,
            });
          }
        })
        .catch(() => {});
      const { rawToken } = authDb.createSession(user.id, entry.client, entry.cliCallback ? 'CLI / TUI' : parseDeviceLabel(req, entry.client));
      authDb.logEvent('login', user.id, String(res.locals.requestId ?? ''));
      if (entry.cliCallback) {
        const handoff = authDb.createHandoffCode(rawToken, user);
        res.redirect(302, `${entry.cliCallback}?code=${encodeURIComponent(handoff)}&state=${encodeURIComponent(state)}`);
        return;
      }
      if (entry.client === 'electron') {
        const handoff = authDb.createHandoffCode(rawToken, user);
        res.redirect(302, `gateloom://auth?code=${encodeURIComponent(handoff)}`);
        return;
      }
      setSessionCookie(req, res, rawToken);
      res.redirect(302, process.env.GATELOOM_SERVE_SITE === '1' ? '/app' : '/');
    } catch {
      res.status(502).send('OAuth callback failed. Please try again.');
    }
  });

  app.post('/api/auth/exchange', (req, res) => {
    const code = typeof (req.body as { code?: unknown })?.code === 'string' ? (req.body as { code: string }).code.trim() : '';
    if (!code) {
      res.status(400).json({ error: 'Missing handoff code.' });
      return;
    }
    const exchanged = authDb.consumeHandoffCode(code);
    if (!exchanged) {
      res.status(401).json({ error: 'Invalid or expired handoff code.' });
      return;
    }
    res.json({ ok: true, token: exchanged.token, user: exchanged.user });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractSessionToken(req);
    const user = authDb.verifySession(token);
    authDb.revokeSession(token);
    if (user) authDb.logEvent('logout', user.id, String(res.locals.requestId ?? ''));
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post('/api/auth/logout-all', (req, res) => {
    const token = extractSessionToken(req);
    const user = authDb.verifySession(token);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const keepMcp = Boolean((req.body as { keepMcp?: unknown } | undefined)?.keepMcp);
    const revoked = authDb.revokeAllSessions(user.id, { keepMcp });
    authDb.logEvent(keepMcp ? `logout_browsers:${revoked}` : `logout_all:${revoked}`, user.id, String(res.locals.requestId ?? ''));
    clearSessionCookie(req, res);
    res.json({ ok: true, revoked, keptMcp: keepMcp });
  });

  app.delete('/api/account', (req, res) => {
    const token = extractSessionToken(req);
    const user = authDb.verifySession(token);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const removedScans = store.clear(user.id);
    authDb.deleteAccount(user.id);
    authDb.logEvent('account_deleted', null, String(res.locals.requestId ?? ''));
    clearSessionCookie(req, res);
    res.json({ ok: true, removedScans });
  });

  function requireSuperAdmin(req: Request, res: Response): AuthUser | null {
    const user = authDb.verifySession(extractSessionToken(req));
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return null;
    }
    if (user.role !== 'super_admin') {
      res.status(403).json({ error: 'Super Admin role required.' });
      return null;
    }
    return user;
  }

  function readDbFileSizeBytes(): number {
    try {
      const dataDir = path.resolve(process.env.GATELOOM_DATA_DIR || path.join(process.cwd(), 'data'));
      const dbPath = path.join(dataDir, 'gateloom.db');
      return fs.statSync(dbPath).size;
    } catch {
      return 0;
    }
  }

  app.get('/api/admin/overview', (req, res) => {
    if (!requireSuperAdmin(req, res)) return;
    const mem = process.memoryUsage();
    res.json({
      ...authDb.adminOverview(),
      system: {
        nodeVersion: process.version,
        platform: process.platform,
        uptimeSec: Math.floor(process.uptime()),
        rssBytes: mem.rss,
        heapUsedBytes: mem.heapUsed,
        dbSizeBytes: readDbFileSizeBytes(),
        authRequired: process.env.GATELOOM_REQUIRE_AUTH === '1',
        localPathsAllowed: process.env.GATELOOM_ALLOW_LOCAL_PATHS === '1' && process.env.GATELOOM_REQUIRE_AUTH !== '1',
        oauthConfigured: Boolean(process.env.GITHUB_OAUTH_CLIENT_ID && process.env.GITHUB_OAUTH_CLIENT_SECRET),
        githubAppConfigured: getGitHubAppConfig().configured,
        adminAuthConfigured: isAdminAuthConfigured(),
        serverTime: new Date().toISOString(),
      },
    });
  });

  app.post('/api/admin/users/:id/suspend', (req, res) => {
    const admin = requireSuperAdmin(req, res);
    if (!admin) return;
    const targetId = req.params.id;
    if (targetId === admin.id) {
      res.status(400).json({ error: 'You cannot suspend your own Super Admin account.' });
      return;
    }
    const suspended = Boolean((req.body as { suspended?: unknown })?.suspended);
    if (!authDb.setSuspended(targetId, suspended)) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    authDb.logEvent(suspended ? 'user_suspended' : 'user_unsuspended', targetId, String(res.locals.requestId ?? ''));
    res.json({ ok: true, id: targetId, suspended });
  });

  app.post('/api/admin/users/:id/plan', (req, res) => {
    if (!requireSuperAdmin(req, res)) return;
    const plan = (req.body as { plan?: unknown })?.plan;
    if (plan !== 'free' && plan !== 'pro' && plan !== 'team') {
      res.status(400).json({ error: 'Invalid plan (expected free | pro | team).' });
      return;
    }
    if (!authDb.setPlan(req.params.id, plan)) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    authDb.logEvent(`plan_updated:${plan}`, req.params.id, String(res.locals.requestId ?? ''));
    res.json({ ok: true, id: req.params.id, plan });
  });

  app.post('/api/admin/users/:id/role', (req, res) => {
    const admin = requireSuperAdmin(req, res);
    if (!admin) return;
    const targetId = req.params.id;
    const role = (req.body as { role?: unknown })?.role;
    if (role !== 'user' && role !== 'super_admin') {
      res.status(400).json({ error: 'Invalid role (expected user | super_admin).' });
      return;
    }
    if (targetId === admin.id && role !== 'super_admin') {
      res.status(400).json({ error: 'You cannot demote your own Super Admin account.' });
      return;
    }
    if (!authDb.setRole(targetId, role)) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    authDb.logEvent(`role_updated:${role}`, targetId, String(res.locals.requestId ?? ''));
    res.json({ ok: true, id: targetId, role });
  });

  app.post('/api/admin/users/:id/revoke-sessions', (req, res) => {
    if (!requireSuperAdmin(req, res)) return;
    const revoked = authDb.revokeAllSessions(req.params.id);
    authDb.logEvent(`admin_revoked_sessions:${revoked}`, req.params.id, String(res.locals.requestId ?? ''));
    res.json({ ok: true, id: req.params.id, revoked });
  });

  app.delete('/api/admin/users/:id/scans', (req, res) => {
    if (!requireSuperAdmin(req, res)) return;
    const removedScans = store.clear(req.params.id);
    authDb.logEvent(`admin_purged_scans:${removedScans}`, req.params.id, String(res.locals.requestId ?? ''));
    res.json({ ok: true, id: req.params.id, removedScans });
  });

  app.delete('/api/admin/installations/:installationId', (req, res) => {
    if (!requireSuperAdmin(req, res)) return;
    const installationId = req.params.installationId;
    if (!authDb.adminRemoveInstallation(installationId)) {
      res.status(404).json({ error: 'GitHub App installation not found.' });
      return;
    }
    authDb.logEvent(`admin_unlinked_app:${installationId}`, null, String(res.locals.requestId ?? ''));
    res.json({ ok: true, installationId });
  });

  app.get('/api/admin/audit/export', (req, res) => {
    if (!requireSuperAdmin(req, res)) return;
    const limit = Number(req.query.limit ?? 500);
    const events = authDb.listAuditEvents(Number.isFinite(limit) ? limit : 500);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="gateloom-admin-audit.json"');
    res.send(JSON.stringify({ exportedAt: new Date().toISOString(), count: events.length, events }, null, 2));
  });

  app.delete('/api/admin/users/:id', (req, res) => {
    const admin = requireSuperAdmin(req, res);
    if (!admin) return;
    const stepUpTotp = req.header('x-admin-totp')?.trim();
    if (process.env.ADMIN_TOTP_SECRET && (process.env.GATELOOM_REQUIRE_STEP_UP === '1' || stepUpTotp !== undefined)) {
      const matched = verifyTotpStep(process.env.ADMIN_TOTP_SECRET, stepUpTotp ?? '', Date.now(), 1, lastAdminTotpStep);
      if (matched === null) {
        res.status(403).json({ error: 'Step-up authenticator code required for this action.' });
        return;
      }
      lastAdminTotpStep = matched;
    }
    const targetId = req.params.id;
    if (targetId === admin.id) {
      res.status(400).json({ error: 'You cannot delete your own Super Admin account.' });
      return;
    }
    const removedScans = store.clear(targetId);
    authDb.deleteAccount(targetId);
    authDb.logEvent('admin_deleted_user', targetId, String(res.locals.requestId ?? ''));
    res.json({ ok: true, id: targetId, removedScans });
  });

  app.get('/api/auth/mcp-token', (req, res) => {
    const user = authDb.verifySession(extractSessionToken(req));
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    res.json(authDb.getMcpTokenStatus(user.id));
  });

  app.post('/api/auth/mcp-token', (req, res) => {
    const user = authDb.verifySession(extractSessionToken(req));
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const issued = authDb.issueMcpToken(user.id);
    authDb.logEvent('mcp_token_issued', user.id, String(res.locals.requestId ?? ''));
    res.json({ ok: true, token: issued.rawToken, expiresAt: issued.expiresAt });
  });

  app.delete('/api/auth/mcp-token', (req, res) => {
    const user = authDb.verifySession(extractSessionToken(req));
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const removed = authDb.revokeMcpToken(user.id);
    authDb.logEvent('mcp_token_revoked', user.id, String(res.locals.requestId ?? ''));
    res.json({ ok: true, removed });
  });
}
