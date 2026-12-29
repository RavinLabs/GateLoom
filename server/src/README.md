# server/src/

Backend source. One responsibility per file; folders group related tools.

| File / folder | Responsibility |
|---|---|
| `index.ts` | Entry point only: loads `./env.js`, then listens on `PORT`. No logic. |
| `env.ts` | Zero-dependency `.env` loader (`server/.env` + repo-root `.env`, never overwrites existing env vars) |
| `authDb.ts` | SQLite auth tables (`users`, SHA-256 `sessions`, `audit_events`) sharing `gateloom.db` (zero raw OAuth tokens stored) |
| `app.ts` | Express app: routes (`/api/health`, `/api/github/*`, `/api/scans`, diff/audit downloads), static web serving |
| `middleware.ts` | Request ID (`X-Request-Id`), Grade-A security headers (`nosniff`, `DENY`, `Referrer-Policy`, HTTPS `HSTS`), structured JSON request logger, Origin CSRF guard, and per-IP rate limiter |
| `pipeline.ts` | Agent pipeline orchestration: scan → correlate → patch/verify → advise → audit |
| `types.ts` | Shared domain types (files, findings, chains, graph, patches, audit) |
| `scanner/` | Deterministic rule scanners per file kind (see its README) |
| `patcher/` | Deterministic patchers + re-verify loop (see its README) |
| `graph/` | Cross-file chains + blast-radius graph builder (see its README) |
| `github.ts` | Safe GitHub config fetching across all 8 scanner categories (strict URL validation, `MAX_FILES = 20`, size caps) |
| `githubApp.ts` | Zero-dependency GitHub App client: RS256 JWT, cached 1-hour installation token, repo tree & binary-safe file reading, one-click Pull Request creation, HMAC-SHA256 webhook verification |
| `payloadCrypto.ts` | Optional `AES-256-GCM` at-rest envelope encryption (`GATELOOM_DATA_KEY`) for `scans.payload` with transparent backwards-compatible decryption |
| `quotas.ts` | Per-tenant monthly scan and LLM token quota tracker keyed by plan (`free` / `pro` / `team`), exposed via `GET /api/usage` |
| `fileMime.ts` | Shared MIME type, binary detection, and preview byte caps (`500 KB` text, `8 MB` binary) |
| `browserScanner.ts` | SSRF-safe Level 1 HTTP/TLS security header auditor + optional Level 2 Playwright Chromium runner (`pageTitle`, `consoleErrors`, `failedRequests`, PNG screenshot) |
| `config.ts` | Explicit env resolution: `resolveServerConfig()` + `resolveProviderConfig()` (validated, typed `ConfigError`) |
| `providers/` | Pluggable LLM layer: provider interface, advisor, deterministic fallback (see its README) |
| `tools/` | Typed tool registry; pipeline stages execute as tools (see its README) |
| `cli/` | `gateloom` terminal app: scan/history/show/export/doctor/serve, server client, TUI (see its README) |
| `mcp/` | MCP stdio server exposing GateLoom scan tools to AI clients (see its README) |
| `githubApi.ts` | GitHub token validation + repo listing for the connect-GitHub workspace flow |
| `llmDiscovery.ts` | Provider model discovery (`/models`, Ollama `/api/tags`) + connection test |
| `composer/` | Autonomous SSE tool-calling agent, permissions, auto-compaction & deterministic router (`POST /api/composer`, `/api/composer/stream`, `/api/composer/permission`) (see its README) |
| `events.ts` | Tenant-scoped real-time SSE broadcast bus (`GET /api/events` w/ cookie, Bearer, or `?token=`) |
| `githubOpsApi.ts` | GitHub PR, Actions workflow, dispatch & re-run API client |
| `workspaceRegistry.ts` | Canonicalized local workspace registry (no disk deletion on remove) |
| `routes/` | Express routers for GitHub OAuth/admin (`auth.ts`), GitHub App (`githubApp.ts`), integrations (`integrations.ts`), local workspaces (`workspace.ts`), and browser/header scanner (`browser.ts`) |
| `ghCli.ts` | Native GitHub CLI (`gh`) detection via spawnSync without a shell (doctor/composer) |
| `demos.ts` | Test-fixture config sets (internal, used by tests only) |
| `store.ts` | Multi-tenant persistent scan store (`node:sqlite`, `gateloom.db`, WAL mode, `tenant_id` isolation, fast `summary_json` column, optional `AES-256-GCM` encryption) |
| `audit.ts` | SHA-256 hash-chained audit log |

Rules: ESM with `.js` import suffixes; deterministic code decides validity; LLM never suppresses findings. See `../../docs/ENGINEERING.md`.
