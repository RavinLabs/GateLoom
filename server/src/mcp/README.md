# mcp/

GateLoom MCP (Model Context Protocol) server over stdio JSON-RPC, so AI clients can call
GateLoom tools directly instead of scraping the dashboard.

## Run
```bash
cd server && npm run build && npm run mcp
```
Then point your MCP client at: `node /absolute/path/to/Gateloom/server/dist/src/mcp/server.js`
(with `GITHUB_TOKEN` in env for private repos; never pass tokens as tool arguments if you can avoid it).

## Tools (26)
| Tool | Purpose |
|---|---|
| `gateloom_scan_repo` | Fetch configs from a GitHub repo (public or token/private) and run adaptive full-tree scan |
| `gateloom_scan_local` | Scan a local workspace path on this machine |
| `gateloom_list_scans` / `gateloom_get_scan` | Read stored scan history |
| `gateloom_doctor` | Runtime/provider status (no secrets) |
| `gateloom_header_scan` | SSRF-safe HTTP/TLS security header audit (`A–F` grade) |
| `gateloom_osv_audit` | Standalone 6-lockfile paginated OSV.dev CVE audit |
| `gateloom_repo_posture` | Live GitHub repo posture check (branch protection, checks, secret scanning, Dependabot) |
| `gateloom_export_sarif` | Export SARIF 2.1.0 for GitHub Code Scanning |
| `gateloom_explain` | Explain `CF-001`–`CF-008`, `OSV-CVE`, `APP-*`, and `GOV-*` rules |
| `gateloom_github_get_pr_diff` | Fetch unified diff for a GitHub pull request |
| `gateloom_github_comment_pr` | Post a security review comment on a GitHub PR |
| `gateloom_github_list_branches` | List repository branches |
| `gateloom_github_create_branch` | Create a new branch from a base ref |
| `gateloom_github_search_code` | Cross-repo code search for risky patterns |
| `gateloom_github_bump_cve_pr` | Open a version-bump PR for a fixable OSV-CVE |
| `gateloom_runtime_probe` | Live runtime / TLS / K8s / cloud CSPM posture probe |
| `gateloom_scan_image` | Container image layer/OS CVE scan (Trivy JSON + honest static fallback) |
| `gateloom_ast_sast` | TypeScript Compiler AST + taint SAST scan |
| `gateloom_github_pr_gate` | Native PR Gate: Check Run + inline annotations + sticky PR comment (`dryRun` supported) |
| `gateloom_reachability_audit` | AST dependency reachability (`reachable` / `imported` / `unreachable` / `unknown`) for `OSV-CVE` findings |
| `gateloom_supply_chain_behavior` | Pre-advisory typosquat, install-script, obfuscation & credential-exfiltration analysis |
| `gateloom_polyglot_sast` | Multi-language SAST across TS/JS (AST taint), Python, Go, Java, Rust, and C/C++ |
| `gateloom_custom_rules` | Evaluate custom `.gateloom/rules.yml` org policy DSL rules |
| `gateloom_ci_harden` | CI runner egress/tampering audit & Harden-Runner snippet generator |
| `gateloom_inspect_tarball` | In-memory npm tarball inspection (`registry.npmjs.org` allowlist, zero execution) |

| File | Responsibility |
|---|---|
| `server.ts` | Entry point: stdio transport (SQLite warning silenced for clean JSON-RPC stderr), JSON-RPC dispatch (`initialize`/`ping`/`tools/list`/`tools/call`) |
| `protocol.ts` | Shared JSON-RPC handler (`serverInfo.version` read dynamically from `package.json`) |
| `tools.ts` | Tool definitions + handlers; reuses the same pipeline/store as web and CLI |

## Remote MCP (Streamable HTTP)
The same **`26` tools** are served over HTTP at `POST /mcp` on any running GateLoom server
(stateless JSON-RPC; `GET /mcp` returns transport, auth, and rate-limit metadata).
In SaaS mode (`GATELOOM_REQUIRE_AUTH=1`), `/mcp` requires a valid **per-user personal MCP token**
(`Authorization: Bearer gl_mcp_...`, SHA-256 hashed, 90-day expiry, generated in **Settings → Integrations**
via `/api/auth/mcp-token`) so every call is isolated to the user's own `tenant_id` with
**`60/min` per-tenant rate limiting** and metadata-only `mcp_tool_called` audit logging.
An optional shared `GATELOOM_MCP_TOKEN` fallback is also supported for single-operator self-hosting.
Stdio (`server.ts`) and HTTP (`../routes/integrations.ts`) share one handler in `protocol.ts`.
See [docs/MCP_SERVER.md](../../../docs/MCP_SERVER.md) for setup guides, full 26-tool reference, and live E2E evidence.

## Native GitHub via `gh` CLI
When the `gh` CLI is installed and authenticated on the server machine, the app uses it natively:
status (`GET /api/github/gh-status`), device-flow login started from the UI
(`POST /api/github/gh-login/start`), repo listing (`GET /api/github/gh-repos`), and scans that
reuse gh's own token server-side (`useGhCli: true` on `POST /api/scans`) — the token never reaches the browser.
