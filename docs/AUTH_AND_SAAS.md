# Dual-Mode Auth & SaaS Data Architecture

One single backend (`server/`) and one single SQLite schema (`gateloom.db`, built-in `node:sqlite`, WAL mode) power **Offline Electron**, **Logged-in Electron**, and the **Hosted Web SaaS**.

```mermaid
flowchart LR
  SITE["Landing Page (site/)<br/>Sign in button"] -->|"?auth=login"| WEB["Web App (web/)<br/>WelcomeAuthScreen"]
  EL["Electron Desktop<br/>First-launch Welcome"] -->|"Continue Offline"| LOCAL["Local Embedded Server<br/>(no login, no VPS)"]
  EL -->|"Sign in with GitHub"| OAUTH["VPS /api/auth/github/start"]
  WEB --> OAUTH
  OAUTH -->|"Web: HttpOnly cookie"| API["Express API<br/>server-derived tenant_id"]
  OAUTH -->|"Electron: gateloom://auth?code="| API
  API --> DB["SQLite gateloom.db<br/>users · sessions · scans · audit_events"]
```

## 1. SQLite Tables (`server/src/authDb.ts` + `server/src/store.ts` + `server/src/quotas.ts`)

| Table | Stored Columns | Never Stored |
| :--- | :--- | :--- |
| **`users`** | `id` (GitHub ID, `email:*`, or `admin:*`), `login`, `avatar_url`, `role` (`user`/`super_admin`), `plan` (`free`/`pro`/`team`), `suspended`, `created_at`, `last_login_at` | Plaintext passwords |
| **`sessions`** | `token_hash` (SHA-256), `user_id`, `client` (`web`/`electron`), `expires_at`, `last_seen_at` (throttled `60s` writes) | Raw GitHub OAuth access tokens |
| **`email_otps`** | `email`, `code_hash` (SHA-256 of `email:code`), `attempts` (max 5), `expires_at` (10 min), `created_at` | Raw 6-digit OTP codes |
| **`scans`** | `id`, `tenant_id` (`= user_id`), `created_at`, `summary_json` (fast list reads), `payload` (optional `enc:v2:` per-tenant AAD `AES-256-GCM`) | Full git repos or `.env` secrets |
| **`monthly_usage`** | `tenant_id`, `month`, `scans`, `tokens` (restart-safe monthly plan quotas) | Prompt text or LLM API keys |
| **`audit_events`** | `id`, `user_id`, `action`, `request_id`, `ts` | Request bodies or LLM API keys |

All SQLite connections run with `WAL` mode, `busy_timeout = 5000`, `PRAGMA foreign_keys = ON`, `PRAGMA secure_delete = ON`, and `0o600` file permissions.

## 2. Retention Limits by Plan
- **`free`:** `30` scans per tenant
- **`pro`:** `500` scans per tenant
- **`team`:** `1,000` scans per tenant
- Users can delete any individual scan (`DELETE /api/scans/:id`), clear their history (`DELETE /api/scans`), or delete their entire account (`DELETE /api/account`).

## 3. Auth & Admin API (`server/src/routes/auth.ts`)

| Method & Endpoint | Purpose |
| :--- | :--- |
| `GET /api/auth/config` | Returns `{ oauthConfigured, authRequired, mode }` *(never exposes `ADMIN_EMAIL`)* |
| `POST /api/auth/email/start` | Server-side admin door: if submitted nickname/code matches `ADMIN_EMAIL` (constant-time SHA-256) returns `{ step: 'admin' }`; normal users sign in exclusively with GitHub OAuth |
| `POST /api/auth/admin/verify` | Verifies `ADMIN_EMAIL` + `scrypt2` (`N=32768`, legacy `scrypt$` supported) password + replay-safe RFC 6238 TOTP (per-IP & global 15-min lockout), creates `role: 'super_admin'` session |
| `GET /api/auth/me` | Verifies cookie or `Authorization: Bearer <token>` and returns `{ authenticated, user }` |
| `GET /api/auth/github/start?client=web\|electron` | Starts GitHub OAuth with CSRF `state` nonce (`503` if env vars unset) |
| `GET /api/auth/github/callback` | Exchanges code, discards raw GitHub token, creates hashed session, sets cookie or redirects to `gateloom://auth?code=...` |
| `POST /api/auth/exchange` | Exchanges Electron one-time handoff code for `{ token, user }` |
| `POST /api/auth/logout` | Revokes hashed session row & clears cookie |
| `DELETE /api/account` | Removes user's scans, sessions, and account row |
| `GET /api/admin/overview` | **`super_admin` only (`403` otherwise)** — aggregate KPIs, `users` metadata (`scanCount` only, never code/secrets), active sessions, recent `audit_events` |
| `POST /api/admin/users/:id/suspend` | **`super_admin` only** — suspends/unsuspends user and immediately revokes active sessions on suspend |
| `POST /api/admin/users/:id/plan` | **`super_admin` only** — updates user plan (`free` / `pro` / `team`) |
| `DELETE /api/admin/users/:id` | **`super_admin` only** — deletes user, sessions, and stored scan rows (blocks self-deletion) |

## 4. Environment Variables (VPS Hosting)
```bash
GATELOOM_REQUIRE_AUTH=1
GITHUB_OAUTH_CLIENT_ID=...
GITHUB_OAUTH_CLIENT_SECRET=...
GITHUB_OAUTH_CALLBACK_URL=https://gateloom.averqel.com/api/auth/github/callback
GATELOOM_ALLOWED_ORIGINS=https://gateloom.averqel.com

# Independent Super Admin (decoupled from GitHub OAuth)
# Generate locally with: node scripts/setup-admin.mjs you@domain.com "YourStrongPassphrase"
ADMIN_EMAIL=you@domain.com
ADMIN_PASSWORD_HASH=scrypt2$32768$8$1$<salt>$<hash>
ADMIN_TOTP_SECRET=<BASE32_SECRET>
GATELOOM_DATA_KEY=<random-32-byte-secret-for-enc-v2-at-rest-encryption>
GATELOOM_TRUST_PROXY=1
```
On the landing page (`site/`), set `VITE_APP_URL=https://gateloom.averqel.com`.

> **Security note:** GitHub OAuth accounts are always assigned `role: 'user'`. Nobody can gain `super_admin` access through GitHub — only via your server-side `ADMIN_EMAIL` + `scrypt2` passphrase + replay-safe Google Authenticator TOTP code. In SaaS mode (`GATELOOM_REQUIRE_AUTH=1`), private/loopback SSRF URLs are blocked on LLM discovery and browser scanning, `POST /api/github-app/webhook` requires `GITHUB_APP_WEBHOOK_SECRET`, sensitive routes emit `Cache-Control: no-store, private`, and `Secure` cookies respect `x-forwarded-proto: https`.

## 5. Offline Isolation & UI Details
- **Zero-dependency `.env` loader (`server/src/env.ts`):** Loaded first by `server/src/index.ts`; reads `server/.env` then repo-root `.env` without overwriting explicit env vars.
- **Offline Electron guarantee (`desktop/main.cjs`):** Electron explicitly passes `GATELOOM_REQUIRE_AUTH=0` to its embedded local server so Offline Desktop Mode never inherits a VPS login wall from `.env`.
- **Welcome & Login UI (`WelcomeAuthScreen.tsx`, `AuroraCanvas.tsx`):**
  - Electron first launch shows equal-height **Local Mode** vs **Sign in with GitHub** cards (Cloud Sync targets `https://gateloom.averqel.com` directly — no manual server URL box).
  - Web Sign-in (`/?auth=login`) uses a full-page two-column split layout with `Space Grotesk` display typography and a live 60fps HTML5 canvas aurora/alpine mountain backdrop (100% offline, respects `prefers-reduced-motion`).
## 6. GitHub App Integration (Per-Repo Access, Live File Tree & Webhooks)
Unlike GitHub OAuth (used **only** for sign-in), the optional **GitHub App** lets users pick exact repositories to connect to GateLoom with short-lived 1-hour installation tokens (zero cloned repos, zero SSH keys, zero long-lived PATs).

| Endpoint | Purpose |
| :--- | :--- |
| `GET /api/github-app/status` | Returns `{ configured, slug, installUrl, installations }` |
| `GET /api/github-app/callback` | Links a GitHub App `installation_id` to the signed-in user in SQLite |
| `GET /api/github-app/repos` | Lists repositories granted across the user's installations |
| `GET /api/github-app/tree?owner=&repo=&branch=` | Live recursive GitHub file tree (in-memory, filters `.env`/keys/`node_modules`) |
| `GET /api/github-app/file?owner=&repo=&path=&ref=` | Reads live file content for the Preview tab (blocks secret files) |
| `POST /api/github-app/webhook` | Verifies `X-Hub-Signature-256` and broadcasts `workspace:changed` over SSE |
| `DELETE /api/github-app/installations/:id` | Unlinks an installation from the user's account |

**Local-path lockdown:** `server/src/routes/workspace.ts` enforces `localEnabled = GATELOOM_ALLOW_LOCAL_PATHS === '1' && GATELOOM_REQUIRE_AUTH !== '1'`, so hosted Web/SaaS servers **never** expose the local folder picker.

## 7. Session Hardening, Active Devices & Electron Keychain (`v0.66.0`)

- **Cookie prefix hardening:** On HTTPS production (`NODE_ENV=production` + HTTPS), GateLoom sets **`__Host-gl_session`** (`Path=/; HttpOnly; SameSite=Lax; Secure`, no `Domain` attribute) to block subdomain cookie-injection attacks natively in browsers while remaining backwards-compatible with legacy `gl_session` cookies.
- **Sliding session renewal:** Active `web` and `electron` sessions start with a **14-day** lifetime and silently extend by another 14 days when `< 7` days remain (**90-day** absolute maximum), refreshing `Set-Cookie` automatically on `/api/auth/me`.
- **Active Devices & Sessions Manager (`Settings → Profile`):**
  - `GET /api/auth/sessions` returns lightweight metadata (`id`, `client`, `deviceLabel`, `createdAt`, `lastSeenAt`, `expiresAt`, `isCurrent`) — **never** exposing raw IPs or `token_hash`.
  - `DELETE /api/auth/sessions/:id` revokes any single device immediately without affecting other sessions.
- **Split sign-out controls (`POST /api/auth/logout-all`):**
  - **`Log out this device`** — revokes only the current session.
  - **`Sign out browsers/apps (keep MCP)`** (`{ keepMcp: true }`) — revokes web/desktop sessions while keeping active VS Code / Cursor `gl_mcp_...` tokens running.
  - **`Sign out everywhere (incl. MCP)`** (`{ keepMcp: false }`) — revokes every session across Web, Electron, CLI/TUI, and MCP.
- **Electron OS Keychain (`safeStorage`):** `desktop/main.cjs` exposes `gateloom:secure-token-get`, `gateloom:secure-token-set`, and `gateloom:secure-token-clear`, storing desktop tokens encrypted in `session-token.enc` (`0600`) via Windows DPAPI, macOS Keychain, or Linux Secret Service.
- **Step-up TOTP guard:** `DELETE /api/admin/users/:id` validates `x-admin-totp` whenever supplied or whenever `GATELOOM_REQUIRE_STEP_UP=1` is set on the server.
- **Reload persistence:** `web/src/App.tsx` waits for `/api/auth/me` (`credentials: 'include'`) before showing `<WelcomeAuthScreen />`, and strips `?auth=login` from the URL bar once signed in so reloads never log users out or flash the login screen.

## 8. Single-VPS Production Operations (`gateloom.averqel.com`)

- **Process model:** Single-node `Node 22 + SQLite WAL + PM2 (--instances 1) + Caddy` (automatic Let's Encrypt HTTPS).
- **Serving layout (`GATELOOM_SERVE_SITE=1`):** `/` serves the static marketing site (`site/dist`, `/site-assets/*`); `/app` serves the React web dashboard (`web/dist`, `/assets/*`); `/mcp` serves the authenticated Streamable HTTP MCP server (`26` tools, `60/min` per-tenant rate limit, metadata-only `mcp_tool_called` audit logging).
- **Security headers:** Caddy sets-if-absent `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`.
- **Daily backups:** `/etc/cron.d/gateloom-backup` runs `/usr/local/bin/gateloom-backup.sh` daily at `03:15 UTC` using online `sqlite3.Connection.backup()`, verifies `PRAGMA integrity_check`, sets `0600`, and retains `14` days.
- **Optional host engines:** Official **Trivy `v0.77.0`** (container image CVE scans) and **Playwright Level 2 Chromium** (`GATELOOM_ENABLE_BROWSER=1`, launched on demand) are supported directly on the host.
