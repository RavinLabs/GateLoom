import crypto from 'node:crypto';
import type { Express, Request } from 'express';
import {
  generateOtpCode,
  hashOtpCode,
  isAdminAuthConfigured,
  isConfiguredAdminEmail,
  isResendConfigured,
  isValidEmail,
  normalizeEmail,
  sendOtpEmail,
  verifyPasswordScrypt,
  verifyTotp,
} from '../authCrypto.js';
import { AuthDb, type AuthUser, type ClientKind } from '../authDb.js';
import { buildMagicLinkErrorHtml } from '../authEmailTemplate.js';
import { findUserAppInstallations } from '../githubApp.js';
import type { RunStore } from '../store.js';

const SESSION_COOKIE = 'gl_session';
const STATE_TTL_MS = 1000 * 60 * 10;
const OTP_TTL_MS = 1000 * 60 * 10;
const ADMIN_MAX_FAILS = 5;
const ADMIN_LOCKOUT_MS = 1000 * 60 * 15;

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
  return cookies[SESSION_COOKIE] || undefined;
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
export function registerAuthRoutes(app: Express, authDb: AuthDb, store: RunStore) {
  const pendingStates = new Map<string, { client: ClientKind; expiresAt: number }>();
  const adminFailures = new Map<string, { count: number; lockedUntil: number }>();

  function setSessionCookie(req: Request, res: { setHeader: (name: string, val: string) => void }, rawToken: string) {
    const secureFlag = process.env.NODE_ENV === 'production' && req.secure ? '; Secure' : '';
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${encodeURIComponent(rawToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 14}${secureFlag}`,
    );
  }

  app.get('/api/auth/config', (_req, res) => {
    res.json({
      oauthConfigured: isOAuthConfigured(),
      emailOtpConfigured: isResendConfigured(),
      authRequired: isAuthRequired(),
      mode: isAuthRequired() ? 'saas' : 'local-or-demo',
    });
  });

  app.post('/api/auth/email/start', async (req, res) => {
    const rawEmail = typeof (req.body as { email?: unknown })?.email === 'string'
      ? (req.body as { email: string }).email
      : '';
    if (!isValidEmail(rawEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const email = normalizeEmail(rawEmail);

    // Server-side match only: ADMIN_EMAIL is never sent to or exposed in the browser bundle.
    if (isAdminAuthConfigured() && isConfiguredAdminEmail(email)) {
      res.json({ ok: true, step: 'admin' });
      return;
    }

    if (!isResendConfigured()) {
      res.status(503).json({
        error: 'Email sign-in is not configured on this server yet. Add RESEND_API_KEY to enable OTP codes.',
      });
      return;
    }

    const code = generateOtpCode();
    authDb.saveEmailOtp(email, hashOtpCode(email, code), OTP_TTL_MS);
    const publicBase =
      (process.env.GATELOOM_PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
    const magicLinkUrl = `${publicBase}/api/auth/email/magic?email=${encodeURIComponent(email)}&code=${encodeURIComponent(code)}`;
    const sent = await sendOtpEmail(email, code, magicLinkUrl);
    if (!sent.ok) {
      res.status(502).json({ error: sent.error ?? 'Failed to send verification email.' });
      return;
    }
    authDb.logEvent('otp_sent', null, String(res.locals.requestId ?? ''));
    res.json({ ok: true, step: 'otp' });
  });

  app.get('/api/auth/email/magic', (req, res) => {
    const rawEmail = typeof req.query.email === 'string' ? req.query.email : '';
    const code = typeof req.query.code === 'string' ? req.query.code.replace(/\s+/g, '') : '';
    if (!isValidEmail(rawEmail) || !/^\d{6}$/.test(code)) {
      res.status(400).type('html').send(buildMagicLinkErrorHtml('This sign-in link is invalid.'));
      return;
    }
    const email = normalizeEmail(rawEmail);
    if (isConfiguredAdminEmail(email)) {
      res.status(403).type('html').send(buildMagicLinkErrorHtml('Use password and authenticator verification for this account.'));
      return;
    }
    const check = authDb.verifyAndConsumeEmailOtp(email, hashOtpCode(email, code));
    if (!check.ok) {
      const msg =
        check.reason === 'expired'
          ? 'This sign-in link has expired. Please request a new one.'
          : 'This sign-in link has already been used or is invalid.';
      res.status(401).type('html').send(buildMagicLinkErrorHtml(msg));
      return;
    }
    const user = authDb.upsertEmailUser(email, 'user');
    if (user.suspended) {
      res.status(403).type('html').send(buildMagicLinkErrorHtml('This account is suspended.'));
      return;
    }
    const { rawToken } = authDb.createSession(user.id, 'web');
    authDb.logEvent('login_email_magic', user.id, String(res.locals.requestId ?? ''));
    setSessionCookie(req, res, rawToken);
    res.redirect(302, '/');
  });

  app.post('/api/auth/email/verify', (req, res) => {
    const body = (req.body ?? {}) as { email?: unknown; code?: unknown; client?: unknown };
    const rawEmail = typeof body.email === 'string' ? body.email : '';
    const code = typeof body.code === 'string' ? body.code.replace(/\s+/g, '') : '';
    const client: ClientKind = body.client === 'electron' ? 'electron' : 'web';

    if (!isValidEmail(rawEmail) || !/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Enter a valid email and 6-digit verification code.' });
      return;
    }
    const email = normalizeEmail(rawEmail);
    if (isConfiguredAdminEmail(email)) {
      res.status(403).json({ error: 'Use password and authenticator verification for this account.' });
      return;
    }

    const check = authDb.verifyAndConsumeEmailOtp(email, hashOtpCode(email, code));
    if (!check.ok) {
      const msg =
        check.reason === 'expired'
          ? 'This code has expired. Request a new one.'
          : check.reason === 'too_many_attempts'
            ? 'Too many incorrect attempts. Request a new code.'
            : 'Invalid verification code.';
      res.status(401).json({ error: msg });
      return;
    }

    const user = authDb.upsertEmailUser(email, 'user');
    if (user.suspended) {
      res.status(403).json({ error: 'This account is suspended.' });
      return;
    }
    const { rawToken } = authDb.createSession(user.id, client);
    authDb.logEvent('login_email', user.id, String(res.locals.requestId ?? ''));
    setSessionCookie(req, res, rawToken);
    res.json({ ok: true, token: rawToken, user });
  });

  app.post('/api/auth/admin/verify', (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const failState = adminFailures.get(ip);
    if (failState && failState.lockedUntil > Date.now()) {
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

    const emailOk = isValidEmail(rawEmail) && isConfiguredAdminEmail(rawEmail);
    const passwordOk = verifyPasswordScrypt(password, process.env.ADMIN_PASSWORD_HASH ?? '');
    const totpOk = verifyTotp(process.env.ADMIN_TOTP_SECRET ?? '', totpCode);

    if (!emailOk || !passwordOk || !totpOk) {
      const nextCount = (failState?.count ?? 0) + 1;
      adminFailures.set(ip, {
        count: nextCount >= ADMIN_MAX_FAILS ? 0 : nextCount,
        lockedUntil: nextCount >= ADMIN_MAX_FAILS ? Date.now() + ADMIN_LOCKOUT_MS : 0,
      });
      authDb.logEvent('admin_login_failed', null, String(res.locals.requestId ?? ''));
      res.status(401).json({ error: 'Invalid credentials or authenticator code.' });
      return;
    }

    adminFailures.delete(ip);
    const email = normalizeEmail(rawEmail);
    const user = authDb.upsertEmailUser(email, 'super_admin');
    const { rawToken } = authDb.createSession(user.id, client);
    authDb.logEvent('admin_login', user.id, String(res.locals.requestId ?? ''));
    setSessionCookie(req, res, rawToken);
    res.json({ ok: true, token: rawToken, user });
  });

  app.get('/api/auth/me', (req, res) => {
    const token = extractSessionToken(req);
    const user: AuthUser | null = authDb.verifySession(token);
    res.json({ authenticated: Boolean(user), user });
  });

  app.get('/api/auth/github/start', (req, res) => {
    if (!isOAuthConfigured()) {
      res.status(503).json({
        error: 'GitHub OAuth is not configured on this server. Set GITHUB_OAUTH_CLIENT_ID and GITHUB_OAUTH_CLIENT_SECRET.',
      });
      return;
    }
    const client: ClientKind = req.query.client === 'electron' ? 'electron' : 'web';
    const state = crypto.randomBytes(20).toString('base64url');
    pendingStates.set(state, { client, expiresAt: Date.now() + STATE_TTL_MS });
    const redirectUri =
      process.env.GITHUB_OAUTH_CALLBACK_URL ||
      `${req.protocol}://${req.get('host')}/api/auth/github/callback`;
    const params = new URLSearchParams({
      client_id: process.env.GITHUB_OAUTH_CLIENT_ID ?? '',
      redirect_uri: redirectUri,
      scope: 'read:user',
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
      const ghUser = (await userRes.json()) as { id: number; login: string; avatar_url?: string };
      // Note: tokenData.access_token is intentionally discarded here and never persisted.
      const user = authDb.upsertGitHubUser({
        id: String(ghUser.id),
        login: ghUser.login,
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
      const { rawToken } = authDb.createSession(user.id, entry.client);
      authDb.logEvent('login', user.id, String(res.locals.requestId ?? ''));
      if (entry.client === 'electron') {
        const handoff = authDb.createHandoffCode(rawToken, user);
        res.redirect(302, `gateloom://auth?code=${encodeURIComponent(handoff)}`);
        return;
      }
      const secureFlag = process.env.NODE_ENV === 'production' && req.secure ? '; Secure' : '';
      res.setHeader(
        'Set-Cookie',
        `${SESSION_COOKIE}=${encodeURIComponent(rawToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 14}${secureFlag}`,
      );
      res.redirect(302, '/');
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
    res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
    res.json({ ok: true });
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
    res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
    res.json({ ok: true, removedScans });
  });

  app.get('/api/admin/overview', (req, res) => {
    const user = authDb.verifySession(extractSessionToken(req));
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (user.role !== 'super_admin') {
      res.status(403).json({ error: 'Super Admin role required.' });
      return;
    }
    res.json(authDb.adminOverview());
  });

  app.post('/api/admin/users/:id/suspend', (req, res) => {
    const admin = authDb.verifySession(extractSessionToken(req));
    if (!admin) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (admin.role !== 'super_admin') {
      res.status(403).json({ error: 'Super Admin role required.' });
      return;
    }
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
    const admin = authDb.verifySession(extractSessionToken(req));
    if (!admin) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (admin.role !== 'super_admin') {
      res.status(403).json({ error: 'Super Admin role required.' });
      return;
    }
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

  app.delete('/api/admin/users/:id', (req, res) => {
    const admin = authDb.verifySession(extractSessionToken(req));
    if (!admin) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (admin.role !== 'super_admin') {
      res.status(403).json({ error: 'Super Admin role required.' });
      return;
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
}
