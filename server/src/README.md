# server/src/

Backend source. One responsibility per file; folders group related tools.

| File / folder | Responsibility |
|---|---|
| `index.ts` | Entry point: loads `./env.js`, listens on `PORT`, handles graceful `SIGTERM`/`SIGINT` draining (`10s` timeout) |
| `env.ts` | Zero-dependency `.env` loader (`server/.env` + repo-root `.env`, never overwrites existing env vars) |
| `authDb.ts` | SQLite auth tables (`users`, SHA-256 `sessions` w/ `60s` throttled `last_seen_at`, `audit_events`, `github_installations` w/ persistent `cached_repos_json` & `repos_synced_at`); `WAL`, `foreign_keys = ON`, `secure_delete = ON` |
| `app.ts` | Express app: `app.disable('x-powered-by')`, `trust proxy`, tiered rate limits (`240/min` API, `30/min` heavy POST), routes, `GET /api/composer/tools` w/ live `contextMeta`, immutable `/assets/*` caching, static web serving |
| `middleware.ts` | Request ID (`X-Request-Id`), Grade-A security headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control: no-store` on sensitive routes, HTTPS `HSTS`), structured JSON request logger, Origin CSRF guard, and tiered per-IP rate limiter |
| `pipeline.ts` | Agent pipeline orchestration: scan → correlate → patch/verify → advise → audit |
| `types.ts` | Shared domain types (files, findings, chains, graph, patches, audit) |
| `scanner/` | Deterministic rule scanners per file kind (see its README) |
| `patcher/` | Deterministic patchers + re-verify loop (see its README) |
| `graph/` | Cross-file chains + blast-radius graph builder (see its README) |
| `github.ts` | Adaptive full-tree GitHub config & security-code fetcher across all 8 scanner categories (`fetchGitHubRepoSnapshot`, `MAX_FILES = 60`, `8`-worker parallel fetch, `2 MB` lockfiles, stack detection & coverage metadata) |
| `githubApp.ts` | Zero-dependency GitHub App client: RS256 JWT, cached 1-hour installation token, persistent SQLite repo cache fallback, repo tree & binary-safe file reading, one-click Pull Request creation, HMAC-SHA256 webhook verification |
| `payloadCrypto.ts` | Optional `enc:v2:` `AES-256-GCM` at-rest envelope encryption (`GATELOOM_DATA_KEY`) with per-tenant HMAC-derived keys + `tenantId` AAD binding (backwards-compatible with `enc:v1:` and plaintext) |
| `quotas.ts` | Restart-safe SQLite (`monthly_usage`) per-tenant monthly scan & LLM token quota tracker keyed by plan (`free` / `pro` / `team`), exposed via `GET /api/usage` |
| `fileMime.ts` | Shared MIME type, binary detection, and preview byte caps (`500 KB` text, `8 MB` binary) |
| `browserScanner.ts` | SSRF-safe Level 1 HTTP/TLS security header auditor + optional Level 2 Playwright Chromium runner (`pageTitle`, `consoleErrors`, `failedRequests`, PNG screenshot) |
| `config.ts` | Explicit env resolution: `resolveServerConfig()` + `resolveProviderConfig()` (validated, typed `ConfigError`) |
| `providers/` | Pluggable LLM layer: provider interface, advisor, deterministic fallback (see its README) |
| `tools/` | Typed tool registry; pipeline stages execute as tools (see its README) |
| `cli/` | `gateloom` terminal app: scan/history/show/export/doctor/serve, server client, TUI (see its README) |
| `mcp/` | MCP stdio server exposing GateLoom scan tools to AI clients (see its README) |
| `githubApi.ts` | GitHub token validation + repo listing for the connect-GitHub workspace flow |
| `llmDiscovery.ts` | Provider model discovery (`/models`, Ollama `/api/tags`) + connection test |
| `githubPowerOps.ts` | Power-user GitHub REST helpers: PR diff, PR comment, branch list/create, code search, and single-package `OSV-CVE` bump PRs |
| `composer/` | Autonomous SSE tool-calling agent (40 tools), **OpenUI Lang** prompt (`openUiPrompt.ts`), `ask / auto / full` approval policy (`permissions.ts`), mid-loop MCQ/custom questions (`userQuestions.ts`), auto-compaction & deterministic router (`POST /api/composer`, `/api/composer/stream`, `/api/composer/permission`, `/api/composer/question`) (see its README) |
| `events.ts` | Tenant-scoped real-time SSE broadcast bus (`GET /api/events` w/ cookie, Bearer, or `?token=`) including `composer:sessions:changed` |
| `githubOpsApi.ts` | GitHub PR, Actions workflow, dispatch & re-run API client |
| `workspaceRegistry.ts` | Canonicalized local workspace registry (no disk deletion on remove) |
| `composerSessionsDb.ts` | Multi-tenant SQLite (`composer_sessions`) chat session store sharing `gateloom.db` (`WAL`, `secure_delete = ON`, `enc:v2:` per-tenant AAD AES-256-GCM payloads) |
| `routes/` | Express routers for GitHub OAuth/admin (`auth.ts`), GitHub App (`githubApp.ts`), integrations (`integrations.ts`), local workspaces (`workspace.ts`), browser/header scanner (`browser.ts`), and Composer sessions (`composerSessions.ts`) |
| `ghCli.ts` | Native GitHub CLI (`gh`) detection via spawnSync without a shell (doctor/composer) |
| `demos.ts` | Test-fixture config sets (internal, used by tests only) |
| `store.ts` | Multi-tenant persistent scan store (`node:sqlite`, `gateloom.db`, WAL mode, `tenant_id` isolation, `summary_json`-only list reads, `enc:v2:` per-tenant AAD encryption) |
| `audit.ts` | SHA-256 hash-chained audit log |

Rules: ESM with `.js` import suffixes; deterministic code decides validity; LLM never suppresses findings. See `../../docs/ENGINEERING.md`.
