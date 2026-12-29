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

## 1. The 5 SQLite Tables (`server/src/authDb.ts` + `server/src/store.ts`)

| Table | Stored Columns | Never Stored |
| :--- | :--- | :--- |
| **`users`** | `id` (GitHub ID, `email:*`, or `admin:*`), `login`, `avatar_url`, `role` (`user`/`super_admin`), `plan` (`free`/`pro`/`team`), `suspended`, `created_at`, `last_login_at` | Plaintext passwords |
| **`sessions`** | `token_hash` (SHA-256), `user_id`, `client` (`web`/`electron`), `expires_at`, `last_seen_at` | Raw GitHub OAuth access tokens |
| **`email_otps`** | `email`, `code_hash` (SHA-256 of `email:code`), `attempts` (max 5), `expires_at` (10 min), `created_at` | Raw 6-digit OTP codes |
| **`scans`** | `id`, `tenant_id` (`= user_id`), `created_at`, `payload` (findings, chains, diff, SHA-256 audit receipt) | Full git repos or `.env` secrets |
| **`audit_events`** | `id`, `user_id`, `action`, `request_id`, `ts` | Request bodies or LLM API keys |

## 2. Retention Limits by Plan
- **`free`:** `30` scans per tenant
- **`pro`:** `500` scans per tenant
- **`team`:** `1,000` scans per tenant
- Users can delete any individual scan (`DELETE /api/scans/:id`), clear their history (`DELETE /api/scans`), or delete their entire account (`DELETE /api/account`).

## 3. Auth & Admin API (`server/src/routes/auth.ts`)

| Method & Endpoint | Purpose |
| :--- | :--- |
| `GET /api/auth/config` | Returns `{ oauthConfigured, emailOtpConfigured, authRequired, mode }` *(never exposes `ADMIN_EMAIL`)* |
| `POST /api/auth/email/start` | Checks email: if `ADMIN_EMAIL` matches server-side returns `{ step: 'admin' }`; otherwise sends a dark interactive 6-digit OTP + one-click magic link email via Resend (`server/src/authEmailTemplate.ts`) and returns `{ step: 'otp' }` |
| `GET /api/auth/email/magic` | One-click email button handler: consumes the exact same hashed single-use OTP (blocks `ADMIN_EMAIL`), sets `HttpOnly` cookie, redirects straight to `/` |
| `POST /api/auth/email/verify` | Verifies hashed 6-digit OTP (10-min TTL, max 5 attempts), creates `role: 'user'` session cookie |
| `POST /api/auth/admin/verify` | Verifies `ADMIN_EMAIL` + `crypto.scrypt` password + RFC 6238 Google Authenticator TOTP (5 fails → 15-min lockout), creates `role: 'super_admin'` session |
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

# Passwordless Email OTP via Resend
RESEND_API_KEY=re_...
RESEND_FROM_EMAIL=GateLoom <onboarding@resend.dev>

# Independent Super Admin (decoupled from GitHub OAuth)
# Generate locally with: node scripts/setup-admin.mjs you@domain.com "YourStrongPassphrase"
ADMIN_EMAIL=you@domain.com
ADMIN_PASSWORD_HASH=scrypt$<salt>$<hash>
ADMIN_TOTP_SECRET=<BASE32_SECRET>
```
On the landing page (`site/`), set `VITE_APP_URL=https://gateloom.averqel.com`.

> **Security note:** GitHub OAuth accounts are always assigned `role: 'user'`. Nobody can gain `super_admin` access through GitHub — only via your server-side `ADMIN_EMAIL` + `scrypt` passphrase + Google Authenticator TOTP code.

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
