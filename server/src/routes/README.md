# routes/

Integration route registrars mounted from `../app.ts`:

- `auth.ts` — GitHub OAuth (`/api/auth/config`, `/api/auth/github/start`, `/api/auth/github/callback`, `/api/auth/exchange`, `/api/auth/me`, `/api/auth/logout`), `DELETE /api/account`, and `super_admin`-only `GET /api/admin/overview` (raw OAuth tokens discarded immediately; sessions SHA-256 hashed in SQLite).
- `integrations.ts` — `gh` status/login-start/repos, LLM discovery/test routes, and remote MCP `ALL /mcp`.
- `workspace.ts` — Opt-in local workspace routes (`GATELOOM_ALLOW_LOCAL_PATHS=1`, `defaultRoot: undefined` so no folder is auto-assigned) plus `GET /api/workspace/git-remote` returning `githubSlug`, `branch`, `dirty` (`git status --porcelain`), `ghLogin`, and `accountMatches`.
