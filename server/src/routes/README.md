# routes/

Integration route registrars mounted from `../app.ts`:

- `auth.ts` — GitHub OAuth (`/api/auth/config`, `/api/auth/github/start`, `/api/auth/github/callback`, `/api/auth/exchange`, `/api/auth/me`, `/api/auth/logout`, `/api/auth/logout-all`), Super Admin password + TOTP login, `DELETE /api/account`, and `super_admin`-only `/api/admin/*` routes (raw OAuth tokens discarded immediately; sessions SHA-256 hashed in SQLite).
- `githubApp.ts` — GitHub App routes (`/api/github-app/status`, `/callback`, `/repos`, `/tree`, binary-safe `/file`, `/webhook`, `DELETE /installations/:id`).
- `browser.ts` — Live URL security header scanner (`GET /api/browser/status`, SSRF-safe `POST /api/browser/scan`) and `super_admin`-only `POST /api/admin/browser-mode` Level 2 runtime toggle.
- `integrations.ts` — `gh` status/login-start/repos (locked down in SaaS mode when `GATELOOM_REQUIRE_AUTH=1`), LLM discovery/test routes, and remote MCP `ALL /mcp`.
- `workspace.ts` — Shared `isLocalAllowed()` guard (`GATELOOM_ALLOW_LOCAL_PATHS === '1' && GATELOOM_REQUIRE_AUTH !== '1'`), opt-in local workspace routes (`defaultRoot: undefined`), binary-safe `/api/workspace/file`, and `GET /api/workspace/git-remote` (`getGhStatus()` guarded by `isLocalAllowed()`).
