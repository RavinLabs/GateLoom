# server/src/

Backend source. One responsibility per file; folders group related tools.

| File / folder | Responsibility |
|---|---|
| `index.ts` | Entry point only: listen on `PORT`. No logic. |
| `app.ts` | Express app: routes (`/api/health`, `/api/demos`, `/api/scans`, diff/audit downloads), static web serving |
| `pipeline.ts` | Agent pipeline orchestration: scan → correlate → patch/verify → advise → audit |
| `types.ts` | Shared domain types (files, findings, chains, graph, patches, audit) |
| `scanner/` | Deterministic rule scanners per file kind (see its README) |
| `patcher/` | Deterministic patchers + re-verify loop (see its README) |
| `graph/` | Cross-file chains + blast-radius graph builder (see its README) |
| `github.ts` | Safe public-GitHub config fetching (strict URL validation, size/count caps) |
| `config.ts` | Explicit env resolution: `resolveServerConfig()` + `resolveProviderConfig()` (validated, typed `ConfigError`) |
| `providers/` | Pluggable LLM layer: provider interface, advisor, deterministic fallback (see its README) |
| `tools/` | Typed tool registry; pipeline stages execute as tools (see its README) |
| `cli/` | `gateloom` terminal app: scan/demos/history/show/export/doctor/serve, server client, TUI (see its README) |
| `demos.ts` | Built-in demo presets |
| `store.ts` | Persistent run history (`data/runs.json`, max 30 runs) |
| `audit.ts` | SHA-256 hash-chained audit log |

Rules: ESM with `.js` import suffixes; deterministic code decides validity; LLM never suppresses findings. See `../../docs/ENGINEERING.md`.
