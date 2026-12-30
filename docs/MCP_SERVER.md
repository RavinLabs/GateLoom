# GateLoom MCP Server — Remote & Local Setup (`26` Tools)

GateLoom ships a production **Model Context Protocol (MCP)** server exposing **`26` deterministic security tools** over both:

- **Remote Streamable HTTP (`POST /mcp`)** — connect VS Code, Cursor, Claude Desktop, Antigravity, or any MCP client to a hosted GateLoom server (e.g. `https://gateloom.averqel.com/mcp`) using **per-user personal MCP tokens (`gl_mcp_...`)** with strict **`tenant_id`** isolation.
- **Local `stdio` (`npm run mcp`)** — run the standalone MCP server directly from your local checkout with zero network exposure.

---

## Architecture & Multi-User Flow

```text
+-----------------------------------------------------------------------+
|                           AI / MCP Clients                            |
|     VS Code  ·  Cursor  ·  Claude Desktop  ·  Antigravity  ·  CLI    |
+------------------------------------+----------------------------------+
                                     |
          Authorization: Bearer gl_mcp_<random>  (or local stdio)
                                     v
+-----------------------------------------------------------------------+
|               GateLoom Server  (/mcp · Streamable HTTP)               |
|  1. Verify Bearer token against SHA-256 hash in SQLite sessions table |
|     (rejects missing / invalid / revoked tokens with HTTP 401)        |
|  2. Resolve exact user -> tenant_id                                   |
|  3. Dispatch JSON-RPC 2.0 to one of 26 deterministic tools            |
+------------------------------------+----------------------------------+
                                     |
                                     v
+-----------------------------------------------------------------------+
|            Scoped Execution (Per-User tenant_id Isolation)            |
|  • In-memory GitHub snapshot fetch (zero repo clone, zero code saved) |
|  • OSV.dev 6-lockfile CVE audit + AST reachability + tarball inspect  |
|  • Polyglot SAST + custom .gateloom/rules.yml + Trivy image scan      |
|  • Native PR Gate check runs, diffs, SARIF 2.1.0 & SHA-256 receipts   |
|  • SQLite WAL RunStore strictly filtered by WHERE tenant_id = ?       |
+-----------------------------------------------------------------------+
```

---

## Per-User Personal MCP Token Lifecycle

GateLoom never uses a single shared password for multi-user SaaS deployments (`GATELOOM_REQUIRE_AUTH=1`). Every user gets their own isolated personal MCP token:

1. Sign in at **`https://<your-gateloom-host>/app`** (GitHub OAuth uses minimum read-only identity scope `read:user user:email`).
2. Open **Settings → Integrations → Your Personal MCP Token**.
3. Click **Generate token**.
   - Generates `gl_mcp_<32-char base64url>` (`crypto.randomBytes(24)`).
   - Stores **only its SHA-256 hash** in SQLite (`sessions` table, `client = 'mcp'`).
   - Displays the raw token **once** and auto-fills the Remote MCP JSON config snippet.
   - Expires automatically after **90 days**.
4. **Rotate** or **Revoke** anytime from the same panel — previous tokens are invalidated immediately (`HTTP 401`).

### Token Management API (Authenticated Users Only)

| Method & Path | Purpose |
| :--- | :--- |
| `GET /api/auth/mcp-token` | Check whether the signed-in user has an active token (`active`, `expiresAt`, `lastSeenAt`). Never returns the token string. |
| `POST /api/auth/mcp-token` | Issue a new `gl_mcp_...` token (revoking any previous MCP token for that user). Returns `{ ok, token, expiresAt }` once. |
| `DELETE /api/auth/mcp-token` | Immediately revoke the user's active MCP token. |

### Optional Shared Server Fallback

For single-operator self-hosting, you may still set `GATELOOM_MCP_TOKEN=<secret>` in `.env`. When `GATELOOM_REQUIRE_AUTH=1`, `/mcp` **always** rejects unauthenticated requests with `401 Unauthorized`.

---

## Client Configuration

### 1. Remote MCP (Streamable HTTP — Recommended for Hosted / VPS)

Works in **VS Code**, **Cursor**, **Claude Desktop**, **Antigravity**, and any Streamable HTTP MCP client:

```json
{
  "mcpServers": {
    "gateloom-remote": {
      "url": "https://gateloom.averqel.com/mcp",
      "headers": {
        "Authorization": "Bearer gl_mcp_<YOUR_PERSONAL_TOKEN>"
      }
    }
  }
}
```

Check endpoint status without sending a token:

```bash
curl -sS https://gateloom.averqel.com/mcp
# {"transport":"streamable-http (stateless)","endpoint":"/mcp","auth":"bearer-required","perUser":true}
```

### 2. Local `stdio` MCP (Zero Server Required)

```bash
cd server && npm run build
npm run mcp
```

```json
{
  "mcpServers": {
    "gateloom": {
      "command": "node",
      "args": ["/absolute/path/to/GateLoom/server/dist/src/mcp/server.js"],
      "env": {}
    }
  }
}
```

> Add `"GITHUB_TOKEN": "<read-only-token>"` inside `env` only if you need to scan private repositories over local `stdio`.

---

## Complete Tool Reference (`26` Tools)

| Category | Tool Name | Purpose |
| :--- | :--- | :--- |
| **Scan** | `gateloom_scan_repo` | Adaptive full-tree scan of a GitHub repo (`60` prioritized files, `8` categories) saved to your `tenant_id` |
| **Scan** | `gateloom_scan_local` | Scan a local workspace directory or config file |
| **GitHub** | `gateloom_repo_posture` | Branch protection, required checks, Dependabot, and secret scanning status |
| **GitHub** | `gateloom_github_pr_gate` | Unified One-Pass PR Gate Check Run + inline annotations + sticky PR comment (`dryRun` supported) |
| **GitHub** | `gateloom_github_get_pr_diff` | Fetch the unified diff of a GitHub Pull Request |
| **GitHub** | `gateloom_github_comment_pr` | Post a security review summary comment on a PR |
| **GitHub** | `gateloom_github_list_branches` | List branches and protection status |
| **GitHub** | `gateloom_github_create_branch` | Create a new branch from a base branch |
| **GitHub** | `gateloom_github_search_code` | Search repository code for risky patterns |
| **GitHub** | `gateloom_github_bump_cve_pr` | Open a single-package bump PR in `package.json` for an OSV-CVE fix |
| **GitHub** | `gateloom_ci_harden` | Audit GitHub Actions workflows & generate Harden-Runner egress policy |
| **Supply Chain** | `gateloom_osv_audit` | Live multi-ecosystem OSV.dev CVE lookup (`6` lockfiles, up to `500` packages) |
| **Supply Chain** | `gateloom_reachability_audit` | AST reachability analysis separating reachable vs unreachable OSV-CVEs |
| **Supply Chain** | `gateloom_supply_chain_behavior` | Pre-advisory typosquat, install-script, obfuscation & exfiltration checks |
| **Supply Chain** | `gateloom_inspect_tarball` | In-memory public npm tarball behavioral inspection (zero script execution) |
| **SAST** | `gateloom_ast_sast` | TypeScript Compiler AST + taint analysis (`SQLi`, `CMDi`, `SSRF`, `eval`) |
| **SAST** | `gateloom_polyglot_sast` | Multi-language SAST across TS/JS, Python, Go, Java, Rust, and C/C++ |
| **SAST** | `gateloom_custom_rules` | Evaluate `.gateloom/rules.yml` org policy rules across a repo or local path |
| **Runtime** | `gateloom_header_scan` | SSRF-safe HTTP/TLS security header audit (Grade `A–F`) |
| **Runtime** | `gateloom_runtime_probe` | Agentless SSRF-safe surface probe & exposed-path checks |
| **Runtime** | `gateloom_scan_image` | Container OS/layer CVE scan via local Trivy CLI (or static fallback) |
| **Ops** | `gateloom_list_scans` | List scans saved under your authenticated `tenant_id` |
| **Ops** | `gateloom_get_scan` | Fetch findings, cross-file chains, agents, diff, and audit trail (tenant-scoped) |
| **Ops** | `gateloom_export_sarif` | Export a tenant-scoped scan as valid SARIF `2.1.0` JSON |
| **Ops** | `gateloom_explain` | Explain cross-file chains (`CF-001`–`CF-008`) or any rule ID |
| **Ops** | `gateloom_doctor` | Report Node runtime, platform, active LLM mode, and model name (never keys) |

---

## Security Guarantees

- **Minimum-privilege GitHub login:** signing in requests only `read:user user:email` — zero repository access until the user explicitly installs the GitHub App on selected repos.
- **Zero plaintext token storage:** personal MCP tokens are hashed with SHA-256 before writing to SQLite.
- **Strict tenant isolation:** `gateloom_list_scans`, `gateloom_get_scan`, `gateloom_export_sarif`, `gateloom_explain`, `gateloom_scan_repo`, and `gateloom_scan_local` all pass the authenticated `tenantId` to `RunStore`.
- **Fail-closed production default:** when `GATELOOM_REQUIRE_AUTH=1`, unauthenticated `POST /mcp` requests immediately return `HTTP 401`.
- **No untrusted code execution:** all parsers, AST analyzers, and tarball inspectors run purely statically in memory.

---

## Verified Live End-to-End Test Evidence (`2026-12-30` · `v0.65.0`)

Measured directly against **`https://gateloom.averqel.com/mcp`** using a temporary isolated test account (`gl_mcp_...` issued via `AuthDb.issueMcpToken`, revoked and deleted immediately after the run):

| Check | Request | Observed Result |
| :--- | :--- | :--- |
| **Discovery / metadata** | `GET /mcp` | **`200`** — `{"transport":"streamable-http (stateless)","endpoint":"/mcp","auth":"bearer-required","perUser":true}` |
| **Unauthenticated block** | `POST /mcp` (`tools/list`, no token) | **`401 Unauthorized`** |
| **Invalid token block** | `POST /mcp` (`tools/list`, fake token) | **`401 Unauthorized`** |
| **MCP handshake** | `POST /mcp` (`initialize`) | **`200`** — `serverInfo: {"name":"gateloom","version":"0.65.0"}` |
| **Tool registry parity** | `POST /mcp` (`tools/list`) | **`200`** — **`26` tools** |
| **Runtime diagnostics** | `tools/call` `gateloom_doctor` | **`200`** (`isError: false`, `node: "v22.23.5"`, `platform: "linux/x64"`, `llmMode: "live_llm"`) |
| **Tenant isolation** | `tools/call` `gateloom_list_scans` (temp tenant) | **`200`** (`isError: false`, `count: 0` — zero cross-tenant leakage) |
| **Live header auditor** | `tools/call` `gateloom_header_scan` (`https://github.com`) | **`200`** (`isError: false`, `grade: "A"`) |
| **Live tarball inspector** | `tools/call` `gateloom_inspect_tarball` (`chalk`) | **`200`** (`isError: false`, `findings: 0`) |
| **Instant revocation** | `revokeMcpToken()` → `POST /mcp` (`tools/list`) | **`401 Unauthorized`** (`revoke count: 1`) |

**Local unit test evidence:** `node --test dist/test/unit/mcpAuth.test.js` → **`1 / 1` passed** (`43.1 ms` — verifies SHA-256 hashing, rotation invalidating previous tokens, `verifySession`, and immediate revocation).
