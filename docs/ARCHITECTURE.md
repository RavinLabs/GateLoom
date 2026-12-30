# GateLoom — Architecture

## 1. Design principle: deterministic engine, LLM advises

| Responsibility | Owner |
|---|---|
| Fetch configs (GitHub API / local disk / paste) | TypeScript (`server/src/github.ts`, `cli/collect.ts`) |
| Parse workflow/compose YAML (span-aware) + Dockerfile | `server/src/scanner/` (`yaml` LineCounter) |
| Security rules with exact line numbers | Deterministic rule engine in `scanner/` |
| Cross-file risk chains + blast-radius graph | `server/src/graph/` |
| Context exceptions (deterministic allowlist) | `scanner/compose.ts` (CTX-LOCAL-DEV) — LLM never suppresses |
| Patches + re-parse/re-scan verification (bounded 2-attempt retry) | `server/src/patcher/` |
| Risk explanations, chain advisor notes | LLM providers (`server/src/providers/`) — advisory only, validated, deterministic fallback |
| Unified diff + SHA-256 hash-chained audit receipt | `server/src/patcher/verify.ts`, `server/src/audit.ts` |

Verification proves *syntax valid + targeted rule cleared + no new rule triggered*.
It does not prove the application still runs — the UI states this disclaimer on every run.

## 2. Agent pipeline (supervisor + subagents)

```text
Composer / Web / CLI / MCP request
  → supervisor agent
      ├─ scanner subagents (per file, parallel ≤3)
      ├─ correlator (pre-patch)
      ├─ patcher subagents (per file, parallel ≤3; frozen-context 2-attempt verify loop)
      ├─ correlator (post-patch)
      ├─ advisor (LLM, advisory only; call logged with prompt hash + model)
      └─ graph builder
  → ScanRun { findings, chains, agents[], patches, auditTrail, summary }
```

Every stage is a registered tool (`server/src/tools/`) emitting typed
`step/start|end|error` events; every subagent emits `agent/spawned|completed|failed`
into the hash-chained audit log. Provider config is resolved explicitly in
`server/src/config.ts`; the browser-supplied per-scan override is validated there
(invalid URLs rejected, unknown `reasoningEffort` values dropped).

## 3. Surfaces (one engine)

- **Web dashboard** (`web/`): React + Vite + React Flow — Overview, Composer (NL operation
  with workspace sidebar), Findings, Graph, Diff, Audit, History, Settings, Integrations;
  docking right sidebar (Start/Files/Preview/Terminal/Runs/Details) and bottom dock.
- **CLI + TUI** (`server/src/cli/`): `gateloom scan/history/show/export/apply/undo/doctor/serve`
  plus a full-screen chat TUI (`--tui`) — same pipeline, local or `--server` mode,
  `--json` for scripting, exit codes 0/1/2. Works in VS Code terminal, Windows Terminal/cmd, bash.
- **MCP server** (`server/src/mcp/`): stdio + Streamable HTTP (`POST /mcp`, **`26` tools**,
  per-user SHA-256 hashed `gl_mcp_...` bearer auth with `tenant_id` isolation when
  `GATELOOM_REQUIRE_AUTH=1`, `60/min` rate limiting, and metadata-only `mcp_tool_called` audit logs).
- **Desktop** (`desktop/`): Electron shell spawning the bundled server + web build.

## 4. Rules (catalog lives in code)

- Workflows: GH-001 permissions, GH-002 write-all, GH-003 pull_request_target head checkout,
  GH-004 script injection, GH-005 unpinned actions, GH-006 secret build-args.
- Dockerfile: DF-001 root user, DF-002 unpinned base, DF-003 secret ARG/ENV, DF-004 ADD remote URL,
  DF-005 missing HEALTHCHECK, DF-006 chmod 777.
- Compose: DC-001 privileged, DC-002 docker.sock, DC-003 hardcoded secrets, DC-004 public DB ports
  (deterministic localhost-dev exception), DC-005 unpinned images, DC-006 no-new-privileges.

Details, IDs and severities: `server/src/scanner/README.md`.

## 5. API surface

| Method & path | Purpose |
|---|---|
| `GET /api/health` | Liveness + LLM mode/model |
| `POST /api/scans` | Scan GitHub URL (+optional token/gh), opt-in local path, or pasted files |
| `GET /api/scans`, `GET /api/scans/:id` | Stored runs (JSON store, newest first) |
| `DELETE /api/scans`, `DELETE /api/scans/:id` | Clear history / delete one run |
| `GET /api/scans/:id/diff` · `/audit` | Verified patch diff / audit receipt downloads |
| `POST /api/composer` | Natural-language operation (intent → action → reply + run) |
| `POST /api/llm/models`, `POST /api/llm/test` | Provider model discovery + connection test |
| `POST /api/github/validate`, `GET /api/github/repos` | Token validation + repo list (per-request token) |
| `GET /api/github/gh-status`, `POST /api/github/gh-login/start`, `GET /api/github/gh-repos` | Native `gh` CLI status/device-login/repos |
| `ALL /mcp` | Remote MCP (`26` tools; per-user `gl_mcp_...` bearer auth, `tenant_id` isolation, `60/min` rate limit, metadata-only audit log) |
| `GET /api/workspace/status`, tree/file endpoints | Local workspace browsing (opt-in env flag) |

## 6. Persistence & security boundaries

- Runs persist to `data/runs.json` (max 30, server cwd) — swap for SQLite later behind `store.ts`.
- No untrusted code execution: configs are parsed statically; the server never clones-and-runs repos.
- Local-path reading is disabled unless `GATELOOM_ALLOW_LOCAL_PATHS=1` on a self-hosted server;
  CLI/MCP/TUI run on the user's machine by design.
- Keys: GitHub/LLM tokens are per-request from the browser or server env; never stored server-side,
  never sent to the browser when obtained via `gh`.
