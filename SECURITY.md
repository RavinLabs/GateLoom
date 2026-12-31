# Security Policy

## Supported Version

| Version | Status |
| :--- | :--- |
| `0.95.x` | Active release line (desktop + TUI + server + site) |

## Implemented Security Boundaries

- **Static analysis only:** GateLoom reads and parses `Dockerfile`, `docker-compose*.yml`, and `.github/workflows/*.yml`. It never clones, executes, or builds untrusted repository code.
- **Local-path opt-in gate:** Server local-filesystem browsing and scanning routes are disabled by default and require explicit `GATELOOM_ALLOW_LOCAL_PATHS=1` (with secret-file and path-traversal guards).
- **Server-only `gh` CLI token handling:** Native GitHub CLI OAuth tokens stay inside the Node server process and are never sent to the browser or renderer.
- **Optional remote MCP bearer fence:** `POST /mcp` enforces bearer authentication whenever an MCP token env var is configured.
- **Host/Origin CSRF guardrail & rate limiting:** `server/src/core/middleware.ts` restricts CORS and blocks cross-origin mutating `/api/*` requests (`403`) unless the origin is loopback or explicitly listed in `GATELOOM_ALLOWED_ORIGINS`. Adds an in-memory per-IP rate limiter (`GATELOOM_RATE_LIMIT_PER_MIN`, default `240` req/min, exempting `/api/health` and `/api/events` SSE), `X-Request-Id` tracing, and structured JSON request logging.
- **Electron renderer isolation:** Desktop shell runs with `contextIsolation: true` and `nodeIntegration: false` via `desktop/preload.cjs`.
- **Owner-only local data permissions & OS keychain:** `~/.gateloom/settings.json`, `~/.gateloom/tui-sessions/`, and `runs.json` are written with POSIX `0700` dir / `0600` file permissions. CLI/TUI `settings.ts` stores API keys in macOS Keychain / Linux `secret-tool` via `server/src/cli/auth/keychain.ts` (zero native addons) when available, writing `apiKey: ""` to disk and falling back to `0600` JSON otherwise.
- **Strict GitHub URL allowlist:** `server/src/github/github.ts` accepts only `https://github.com/<owner>/<repo>` URLs and rejects arbitrary hosts, loopback addresses, and non-GitHub paths to reduce SSRF risk.
- **At-rest envelope encryption:** `server/src/auth/payloadCrypto.ts` supports `enc:v2:` `AES-256-GCM` encryption (`GATELOOM_DATA_KEY`) with per-tenant HMAC-derived keys and `tenantId` AAD binding for stored scans and Composer sessions.
- **Secret-path & traversal guards:** Remote GitHub commits block secret filenames via `isSecretRepoPath()`, and local workspace tools enforce `resolveScopedLocalPath()` against path traversal outside the active workspace.
- **Bounded remote fetches:** Public GitHub fetches enforce adaptive full-tree discovery with file count limits (`MAX_FILES = 60`), text size limits, lockfile size limits (`2 MB`), and request timeouts.
- **No fabricated secrets, digests, or SHAs:** Rules requiring external immutable digests or commit SHAs (`DF-002`, `GH-005`) are flagged `manual_review` instead of inventing values.
- **No silent LLM suppression:** Deterministic context rules (e.g., `CTX-LOCAL-DEV`) govern exceptions; optional LLM output is advisory only.
- **Secret hygiene:** `.env`, credentials, and tokens are excluded via `.gitignore` and `.dockerignore`. Never commit API keys.
- **Non-root container runtime:** The provided `Dockerfile` runs as an unprivileged `gateloom` user.

## Known Limitations (Honest Scope)

- **Multi-tenant SQLite persistence:** `server/src/core/store.ts` persists scans in `gateloom.db` (built-in `node:sqlite`, WAL mode, `0700`/`0600` POSIX modes) scoped by validated `tenant_id` (`X-GateLoom-Tenant` header, defaulting to `default`). Tenants cannot read, delete, clear, or evict one another's runs. Legacy `runs.json` migrates automatically on first startup.
- **Optional GitHub OAuth & server-derived `tenant_id`:** `server/src/auth/authDb.ts` + `server/src/routes/auth.ts` add `users`, SHA-256 hashed `sessions`, and `audit_events` tables inside `gateloom.db`. Raw GitHub OAuth access tokens are discarded immediately after reading the profile. When `GATELOOM_REQUIRE_AUTH=1`, API routes derive `tenant_id` strictly from the verified session (`401` if unauthenticated) and `GET /api/admin/overview` requires `role === 'super_admin'` (`403` otherwise). Electron supports `gateloom://auth?code=...` one-time handoff codes.
- Passing Gateloom's patch re-verification proves only: valid YAML/Dockerfile syntax, targeted rule cleared, and zero new configured rule regressions. It does **not** guarantee runtime correctness or full system security.

## Reporting a Vulnerability

If you discover a security issue (e.g., SSRF bypass, XSS in rendered snippets/diffs, or parser DoS):

1. **Do not** open a public issue with exploit details.
2. Report privately via GitHub Security Advisories on the repository or contact the maintainer directly.
3. Include affected file/line, minimal reproduction steps, and impact summary.
