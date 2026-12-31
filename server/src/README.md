# server/src/

Backend TypeScript source (ESM with `.js` import suffixes). Entry points stay at the root so `dist/src/index.js`, `dist/src/app.js`, CI releases, and Docker/PM2 remain stable.

| File / folder | Responsibility |
|---|---|
| `index.ts` | Entry point: loads `./env.js`, starts background catalog sync, listens on `PORT`, handles graceful `SIGTERM`/`SIGINT` draining (`10s` timeout) |
| `app.ts` | Express app: security settings, tiered rate limits, route mounting, `GET /api/composer/tools`, static web serving |
| `env.ts` | Zero-dependency `.env` loader (`server/.env` + repo-root `.env`, never overwrites existing env vars) |
| `config.ts` | Explicit env resolution: `resolveServerConfig()` + `resolveProviderConfig()` (validated, typed `ConfigError`) |
| `types.ts` | Shared domain types (files, findings, chains, graph, patches, audit, context metadata) |
| `auth/` | Auth DB, cryptographic helpers, `enc:v2:` AES-256-GCM payload encryption, and per-tenant quotas (see `auth/README.md`) |
| `browser/` | SSRF-safe HTTP/TLS header scanner and headless web/Playwright actions (see `browser/README.md`) |
| `github/` | GitHub App, REST API, `gh` CLI, adaptive repo snapshot fetcher, PR Gate, and power ops (see `github/README.md`) |
| `llm/` | Provider model discovery and authoritative `models.dev` metadata catalog sync (see `llm/README.md`) |
| `core/` | Pipeline orchestration, SQLite scan/session stores, audit trail, SSE events, middleware, workspace registry, and MIME helpers (see `core/README.md`) |
| `agents/` | Pipeline supervisor and worker agents |
| `cli/` | `gateloom` terminal app (`scan`, `history`, `show`, `export`, `doctor`, `serve`, `/update`, TUI) |
| `composer/` | Autonomous SSE tool-calling agent, parallel subagents, OpenUI Lang prompt, in-loop compaction, disk spill store, and Anthropic SSE adapter |
| `graph/` | Cross-file risk chains and blast-radius graph builder |
| `mcp/` | MCP stdio server exposing GateLoom scan tools to AI clients |
| `patcher/` | Deterministic patchers + re-verification loop |
| `providers/` | Pluggable LLM provider interface, advisor, and deterministic fallback |
| `routes/` | Express routers mounted by `app.ts` (`auth`, `githubApp`, `integrations`, `workspace`, `browser`, `composerSessions`) |
| `scanner/` | Deterministic rule scanners across all 8 universal config categories |
| `tools/` | Typed tool registry used by the pipeline and Composer |

Rules: deterministic code decides validity; the LLM never suppresses findings. See `../../docs/ENGINEERING.md`.
