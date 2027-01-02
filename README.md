<p align="center">
  <img src="./assets/banner.svg" alt="Gateloom Banner" width="100%" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-v0.95.10-38bdf8?style=for-the-badge" alt="Version" />
  <img src="https://img.shields.io/badge/Node.js-22-339933?style=for-the-badge&logo=node.js&logoColor=white" alt="Node 22" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-3178c6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/React_Flow-12-22d3ee?style=for-the-badge" alt="React Flow" />
  <img src="https://img.shields.io/badge/tests-294%20server%20%2B%20106%20web%20%2B%208%20desktop%20%2B%2013%20site-10b981?style=for-the-badge" alt="Tests Passing" />
  <img src="https://img.shields.io/badge/execution-static_only-f59e0b?style=for-the-badge" alt="Static Only" />
</p>

<p align="center">
  <strong>Universal cross-file DevSecOps &amp; cloud-native security verifier — built fresh for the Zyrelyx Global AI Hackathon.</strong><br/>
  Scans 8 configuration categories in memory with adaptive full-tree discovery (up to 60 files, parallel fetch, 2 MB lockfiles), 6-lockfile paginated <strong>OSV.dev</strong> CVE auditing, TypeScript AST taint SAST, container image scanning, runtime/CSPM probing, SARIF 2.1.0 export, app-security code &amp; governance posture checks (<code>GOV-NO-CI</code>, <code>GOV-NO-CODEOWNERS</code>), persistent SQLite GitHub repo caching, deterministic patch re-verification, SHA-256 audit receipts, and real-time <strong>OpenUI Lang</strong> dashboards (28 components). See <a href="./docs/BENCHMARKS.md"><strong><code>docs/BENCHMARKS.md</code></strong></a> (<code>2.19–3.55 ms</code> API · <code>75%</code> CVE noise cut · <code>62</code> Trivy CVEs in <code>1.07 s</code>), <a href="./docs/MULTI_AGENT_COMPOSER.md"><strong><code>docs/MULTI_AGENT_COMPOSER.md</code></strong></a> (<code>54</code> tools · nested parallel subagents + parallel tools · <code>2.8×</code> speedup · unified diffs &amp; <code>[Review]</code> drawer), <a href="./docs/POWER_USER_SECURITY_SUITE.md"><code>docs/POWER_USER_SECURITY_SUITE.md</code></a>, <a href="./docs/UNIVERSAL_SCANNERS.md"><code>docs/UNIVERSAL_SCANNERS.md</code></a>, <a href="./docs/OPENUI_LANG.md"><code>docs/OPENUI_LANG.md</code></a>, <a href="./docs/BROWSER_AND_PREVIEW.md"><code>docs/BROWSER_AND_PREVIEW.md</code></a>, and <a href="./docs/COMPOSER_AND_WORKSPACE.md"><code>docs/COMPOSER_AND_WORKSPACE.md</code></a>.
</p>

---

## Project Website

The standalone product site is in [`site/`](./site/README.md) (live at [gateloom.averqel.com](https://gateloom.averqel.com)). It includes a real **100% live `1920×1080` chaptered walkthrough video** (`2x` default speed, with `2.5x`/`3x` playback options) covering Overview, Blast-Radius Graph, Findings + `ci.yml` preview, Verified Diff, Audit Trail, Files & Scan Runs, live 4-subagent swarm, live coding self-fix (`+5 -1`), `/compact`, Terminal `doctor`, and `Trajectory & Trace`. The **`/download`** page auto-detects OS/architecture (`Linux` `.deb`/`.rpm`/`.AppImage`, `Windows` `.exe`, `macOS` `.dmg`/`.zip`, `x64`/`ARM64`) to highlight the recommended build while listing every published GitHub release asset. The feedback form opens a prefilled GitHub issue draft and stores no submissions.

```bash
cd site
npm ci
npm run dev       # local preview on port 5174
npm run build     # production files in site/dist/
```

Deploy `site/dist/` to a static host configured to fall back to `index.html` for
client-side routes. See [`site/docs/DEPLOYMENT.md`](./site/docs/DEPLOYMENT.md).

---

## ⚡ Core Capabilities

<table>
  <tr>
    <td width="25%" align="center">
      <h3>🔗 Cross-File Graph</h3>
      <sub>Links workflow secrets, permissions &amp; triggers directly to Dockerfile <code>ARG</code> / <code>ENV</code> / <code>USER</code>.</sub>
    </td>
    <td width="25%" align="center">
      <h3>📐 Exact Line Spans</h3>
      <sub>Uses <code>yaml</code> AST <code>LineCounter</code> — real line citations, never guessed offsets.</sub>
    </td>
    <td width="25%" align="center">
      <h3>🛡️ Verified Patches</h3>
      <sub>Re-parses &amp; re-scans every auto-patch in memory; flags external SHAs/digests <code>manual_review</code>.</sub>
    </td>
    <td width="25%" align="center">
      <h3>🔐 SHA-256 Audit</h3>
      <sub>Hash-chained receipt recording every ingest, context rule, patch attempt &amp; verification.</sub>
    </td>
  </tr>
</table>

---

## ⚙️ Verification Pipeline

<p align="center">
  <img src="./assets/architecture-3d.svg" alt="Gateloom Verification Pipeline" width="100%" />
</p>

> **Core Principle:** *LLM advises only — deterministic parsers and rules are always the source of truth.*  
> With no `LLM_API_KEY` set, Gateloom runs cleanly in **`deterministic_fallback`** mode with zero external API keys required.

### Cross-File Constraint Reconciliation (Why This Matters)
Modern pipelines split truth across **independent configuration systems** that never talk to each other: GitHub Actions workflows (`.github/workflows/*.yml`), container builds (`Dockerfile`), and service orchestration (`docker-compose*.yml`). GateLoom **reconciles conflicting constraints across all three**:

| Independent System Constraint | Conflict Detected Across Files | Deterministic Reconciliation |
| :--- | :--- | :--- |
| CI passes `${{ secrets.* }}` via `build-arg` | `Dockerfile` accepts it as `ARG`/`ENV` (`CF-001`) | Flags cross-file secret leakage into image layers; generates verified patch & unified `git diff` |
| CI grants broad permissions or `pull_request_target` | `Dockerfile` runs as `root` / UID 0 (`CF-002`) | Chains CI trigger risk to runtime container privilege escalation; verifies least-privilege fix |
| CI interpolates untrusted `${{ github.event.* }}` | Docker build job turns text injection into build compromise (`CF-003`) | Rewrites to safe env-var indirection and re-scans in memory to prove 0 regressions |
| Dev Compose exposes DB port on `127.0.0.1` | Looks like an exposed DB rule in isolation | `CTX-LOCAL-DEV` downgrades deterministically with an explicit audit reason (**never** silently dropped by an LLM) |
| Rule needs external `@sha256` digest or commit SHA | Cannot be safely synthesized offline | Marked **`manual_review`** honestly (**never** fabricated) |

---

## 🔍 Cross-File Risk Chains Detected (`CF-001` – `CF-003`)

| Chain ID | Severity | Files Linked | Why Separate Single-File Warnings Miss It |
| :--- | :---: | :--- | :--- |
| **`CF-001`** | `CRITICAL` | `workflow.yml` → `Dockerfile` | A workflow scanner sees a `build-arg`; a Dockerfile linter sees an `ARG`/`ENV` name. Joining both proves a **real GitHub Actions secret enters the built image layer**. |
| **`CF-002`** | `CRITICAL/HIGH` | `workflow.yml` → `Dockerfile` | Broad permissions (`write-all`, missing `permissions`, `pull_request_target`) + a `root` container chain a compromised CI run directly into a **UID 0 production artifact**. |
| **`CF-003`** | `HIGH` | `workflow.yml` → `Dockerfile` | Untrusted `${{ github.event.* }}` interpolation in a `run:` step inside a Docker build job turns text injection into **container build compromise**. |

### Deterministic Context & Patch Honesty Rules

| Guardrail | Behavior |
| :--- | :--- |
| **`CTX-LOCAL-DEV`** | Loopback-only (`127.0.0.1`) DB port inside a dev/override Compose file is deterministically downgraded with an explicit reason — **never** silently suppressed by an LLM. |
| **`manual_review`** | Rules requiring external digests/SHAs or runtime architecture changes (`DF-002`, `DF-004`, `DF-005`, `GH-005`, `DC-001`, `DC-002`) are **never fabricated**. |
| **Verification Scope** | Re-verification proves *syntax valid + targeted rule cleared + 0 new configured regressions* — **not** that the app still runs or the entire system is secure. |

---

## 📊 Verified Observed Results

> Real outputs recorded locally on 2026-12-28 (never fabricated):

| Check | Command | Result |
| :--- | :--- | :--- |
| **Server Unit, Integration & E2E Tests** | `cd server && npm test` | **294 / 294 passed** (`0` failures with clean `GATELOOM_DATA_DIR`, deterministic `--test-concurrency=1` — covers `54` Composer tools [`53` worker tools + `gateloom_spawn_subagents`], `26` MCP tools, parallel subagents, OpenCode-style compaction, disk spill store, Anthropic SSE, headless web tools, `models.dev` catalog sync, SQLite multi-tenant `RunStore`, `enc:v2:` encryption, `middleware`, `osvAudit`, `appSecurityCode`, `sarif`, `githubPowerOps`, `prGate`, `reachability`, `supplyChainBehavior`, `polyglotSast`, `customRules`, `ciHardening`, `runtimeCspm`, `containerImageScan`, `astSast`, OS keychain, TUI & E2E CLI/server) |
| **Playwright Headless Chromium E2E** | `python3 scripts/e2e-playwright.py <url>` | **All checks passed** (`X-Request-Id`, foreign-origin `403`, Composer `GitHub ↔ Local` toggle, lazy-loaded Settings, Overview navigation, split `AuroraCanvas` login screen, `0` console/page errors) |
| **Web Unit & Component Tests** | `cd web && npm test` | **106 / 106 passed** across `22` test files (`3.29s`, `0` failures; includes `messageExport`, `openUiOutput`, `composerQueue`, `composerQuestionCard`, `contextStats`, `rightSidebarTabs`, `rsBrowserTab`, `modelCatalog`, `adminPanel`, React Testing Library + jsdom) |
| **Desktop Packaging & Updater Tests** | `cd desktop && npm test` | **8 / 8 passed** (`package.json`, assets, BMPs, `installer.nsh`, IPC channels, Electron isolation, semver compare, SHA-256 sums, asset picker) |
| **Site Unit Tests & Production Build** | `cd site && npm test && npm run build` | **13 / 13 passed** (`github.test.ts`, `downloads.test.ts` — auto OS/arch detection & grouping) + `tsc --noEmit && vite build` clean |
| **Frontend Production Build** | `cd web && npm run build` | **`tsc --noEmit && vite build`** succeeded (`10.67s`, 0 errors) |
| **Electron Desktop Package (Linux x64)** | `CSC_IDENTITY_AUTO_DISCOVERY=false npx electron-builder --linux AppImage --x64` | **`GateLoom-0.1.0-linux-x86_64.AppImage` (`114 MB`)** built cleanly; unsigned Linux/Windows/macOS (`x64` & `arm64`) CI matrix in `.github/workflows/desktop-release.yml` |
| **Third-Party Dependency Audit** | `node scripts/generate-third-party-notices.mjs` | **47 direct packages** (`9 server + 22 web + 2 desktop + 14 site`), lock entries `88 / 358 / 320 / 210` (auto-generated from installed `package.json` metadata) |
| **Docker Production Container** | `docker build -t gateloom .` · `GET /api/health` | **Built cleanly (`33s`)**, live smoke test `HTTP 200` (`version: 0.15.0`, `storageBackend: "sqlite"`, non-root `gateloom` user, writable `/app/data`) |
| **Live Real-Repo Scans** | `POST /api/scans` with real GitHub URLs | `RavinLabs/GateLoom`: 0 findings, audit valid · `facebook/react`: 6 workflow files, 0 findings, audit valid. Misconfiguration detection, chains, verified patches & `manual_review` paths are covered by automated test fixtures. |

---

## 🚀 Installation & Getting Started

Pick whichever way you want to run GateLoom — **hosted Web app**, **packaged Desktop installers** (Windows / Linux / macOS from GitHub Releases), **CLI & interactive TUI**, or **self-hosted from source / Docker**.

### 1. Web App (Fastest — Zero Install)

1. Open **[https://gateloom.averqel.com/app](https://gateloom.averqel.com/app)**.
2. Click **Sign in with GitHub** (GitHub OAuth — raw OAuth tokens are discarded after profile read; sessions use `HttpOnly` `__Host-` cookies).
3. Connect one or more repositories via the **`gateloom-security` GitHub App** (1-hour installation tokens, zero cloning, zero permanent source storage).
4. Click **Scan** on any repo (or open **Composer**) to inspect **Overview**, **Findings**, **Blast-Radius Graph**, **Verified Diff**, **Audit Trail**, **Terminal**, **Trajectory**, and **Trace**.

---

### 2. Desktop App — Download from GitHub Releases (Windows · Linux · macOS)

Download the prebuilt installer from **[gateloom.averqel.com/download](https://gateloom.averqel.com/download)** (auto-detects your OS & architecture) or directly from **[GitHub Releases](https://github.com/RavinLabs/GateLoom/releases)**:

| OS | Architecture | Package | How to Install & Run |
| :--- | :--- | :--- | :--- |
| **Linux (Ubuntu / Debian / Mint)** | `x64` / `ARM64` | `GateLoom-*-linux-amd64.deb` / `arm64.deb` | `sudo dpkg -i GateLoom-*.deb && gateloom` |
| **Linux (Fedora / RHEL / openSUSE)** | `x64` / `ARM64` | `GateLoom-*-linux-x86_64.rpm` / `aarch64.rpm` | `sudo dnf install ./GateLoom-*.rpm` |
| **Linux (Universal / Portable)** | `x64` / `ARM64` | `GateLoom-*-linux-x86_64.AppImage` / `arm64.AppImage` | `chmod +x GateLoom-*.AppImage && ./GateLoom-*.AppImage` |
| **Windows 10/11** | `x64` / `ARM64` | `GateLoom-*-win-x64.exe` / `arm64.exe` | Double-click installer (supports per-user or all-users install) |
| **macOS (Apple Silicon / Intel)** | `ARM64` / `x64` | `GateLoom-*-mac-arm64.dmg` / `x64.dmg` (or `.zip`) | Open `.dmg`, drag **GateLoom** to **Applications**, and launch |

- **Verify SHA-256 integrity** against `SHA256SUMS-desktop.txt` from the same release:
  ```bash
  # Linux / macOS
  sha256sum -c --ignore-missing SHA256SUMS-desktop.txt

  # Windows PowerShell
  Get-FileHash .\GateLoom-*-win-x64.exe -Algorithm SHA256
  ```
- **In-app auto-updater:** Detects your exact installed format (`.exe`, `.deb`, `.rpm`, `.AppImage`, `.dmg`), verifies `SHA256SUMS-desktop.txt`, reuses cached temp downloads, and updates via the **TitleBar download icon** or **Settings → Updates** with native OS permission prompts.
- **Background tray mode:** Closing the window hides GateLoom to the system tray so SSE streams and MCP `/mcp` keep running (`Quit GateLoom Completely` exits cleanly).
- **Note:** The Electron desktop installer is GUI-only and does not bundle the CLI/TUI binary — install the CLI/TUI separately below.

---

### 3. CLI & Interactive TUI (Windows · Linux · macOS — Node.js 22+)

**Option A — From a GitHub Release bundle (no full git clone):**
```bash
# Download gateloom-vX.Y.Z-bundle.tar.gz (or .zip) from GitHub Releases, then:
tar -xzf gateloom-v*-bundle.tar.gz
cd gateloom-v*-bundle/server
npm ci --omit=dev
node dist/src/cli/index.js --help
```

**Option B — From GitHub source:**
```bash
git clone https://github.com/RavinLabs/GateLoom.git
cd GateLoom/server
npm ci && npm run build
node dist/src/cli/index.js --help
```

**Run CLI & TUI commands (works in bash, PowerShell, and cmd):**
```bash
node dist/src/cli/index.js scan <path|https://github.com/owner/repo> [--json] [--tui] [--server <url>]
node dist/src/cli/index.js header-scan <url> | runtime-probe <url> | image-scan <image> | sast <path>
node dist/src/cli/index.js history | show <id> | export <diff|audit|sarif> <id> -o out
node dist/src/cli/index.js doctor | login | logout | update | serve
node dist/src/cli/index.js --version
node dist/src/cli/index.js tui        # interactive multi-tab terminal TUI (also supports /update & /compact)
```

Exit codes: `0` ok · `1` open critical/high findings or runtime error · `2` usage error.
`--json` makes every command scriptable; `--tui` opens the full-screen terminal UI with **top session tabs** (`Ctrl+N` / `/new`, `Ctrl+W` / `/close`, `Alt+1–9`), **SGR mouse clicking & scrolling**, **31+ LLM providers** (`/provider`), **live model discovery** (`/models`), **thinking effort** (`/thinking`), **in-loop compaction** (`/compact`), **in-terminal updater** (`/update`), and **settings overlay** (`Ctrl+,`).
See [server/src/cli/README.md](./server/src/cli/README.md).

---

### 4. Run Full App Locally from Source (Server + Web + Desktop)

```bash
git clone https://github.com/RavinLabs/GateLoom.git
cd GateLoom
npm --prefix server ci && npm --prefix server run build
npm --prefix web ci && npm --prefix web run build
npm --prefix server run start:local    # API + built React UI at http://localhost:8787
```

*(Optional Electron wrapper from source: `cd desktop && npm ci && npm start`.)*

### 5. Optional: Docker Single-Container / Cloud Deploy (`render.yaml`)
```bash
docker build -t gateloom .
docker run -d -p 8787:8787 -v ./data:/app/data gateloom
```
- Sets `GATELOOM_DATA_DIR=/app/data` with a non-root `gateloom` user and persistent SQLite storage (`gateloom.db`, WAL mode).
- For one-click Render deployment with a persistent `1 GB` disk and safe hosted defaults (`GATELOOM_ALLOW_LOCAL_PATHS` unset), see [render.yaml](./render.yaml).

### GitHub App, MCP Server, Secure Browser & Universal Preview

- **GitHub App (`gateloom-security`):** users sign in via GitHub OAuth and connect selected repositories with cached 1-hour installation tokens (zero cloning, zero permanent source-code storage). Local folder browsing and host `gh` CLI detection are automatically disabled in SaaS mode (`GATELOOM_REQUIRE_AUTH=1`).
- **GateLoom Secure Browser (Right Sidebar):** full IDE-style browser toolbar (`Back`, `Forward`, `Reload`, `Home`, Omnibox, `Header Audit / Live View` toggle, `⋯` menu with Zoom, Copy link, Hard reload, Open external, Clear history) with **SSRF-safe Level 1 HTTP/TLS header auditing** and a **Super Admin Level 2 toggle** (`POST /api/admin/browser-mode`). See [docs/BROWSER_AND_PREVIEW.md](./docs/BROWSER_AND_PREVIEW.md).
- **Universal File Preview (Right Sidebar):** lazy-loaded viewers for **Markdown + live Mermaid diagrams**, **SVG**, **images** (zoom + checkerboard), **PDF**, **Excel/CSV** (multi-sheet), **DOCX**, **PPTX** (slides + notes), **JSON**, and **code** with finding-line highlights.
- **8-Category Universal Scanner:** covers CI/CD (GitHub Actions, GitLab, Azure, Jenkins, CircleCI, Bitbucket), Containers/Compose, Kubernetes/Helm, IaC/Terraform, Serverless/Edge, Package/Supply Chain, Secrets & Headers, and Repo Governance (`MAX_FILES = 60`, parallel fetch, `2 MB` lockfiles, 6-lockfile paginated OSV.dev CVE auditing). See [docs/UNIVERSAL_SCANNERS.md](./docs/UNIVERSAL_SCANNERS.md) and [docs/POWER_USER_SECURITY_SUITE.md](./docs/POWER_USER_SECURITY_SUITE.md).
- **MCP Server (26 tools) & Composer (54 tools):** (`cd server && npm run build && npm run mcp`) exposing `26` tools over local `stdio` or authenticated Streamable HTTP `/mcp` — secured with **per-user SHA-256 hashed MCP tokens (`gl_mcp_...`, 90-day expiry, instant rotate/revoke, strict `tenant_id` isolation)** generated in **Settings → Integrations**. Live hosted endpoint: `https://gateloom.averqel.com/mcp` (`auth: "bearer-required"`, returns `401` without a valid token). Includes scanning, **direct GitHub file commits (`gateloom_github_commit_file`, works on empty repos)**, **headless web search/fetch/crawl (`gateloom_web_search`, `gateloom_web_fetch`, `gateloom_web_crawl` — zero base64 in agent mode)**, **OpenCode-style in-loop compaction (`gateloom_compact_context`, 75–98% auto-threshold, overflow retry, expandable UI divider)**, **disk spill storage (`toolOutput.ts`, 7-day TTL)**, **direct Anthropic `/v1/messages` SSE streaming**, OSV.dev auditing, **AST dependency reachability (`gateloom_reachability_audit`)**, **supply-chain behavioral analysis (`gateloom_supply_chain_behavior`)**, **live static npm tarball inspection (`gateloom_inspect_tarball`)**, **polyglot SAST (`gateloom_polyglot_sast`)**, **custom `.gateloom/rules.yml` org policy DSL (`gateloom_custom_rules` + Web Rule Editor)**, **CI runner hardening & egress generator (`gateloom_ci_harden`)**, repo posture, SARIF 2.1.0 export, **Unified One-Pass PR Gate Check Runs (`gateloom_github_pr_gate`)**, PR review/comment, branch/search/auto-bump PRs, runtime/CSPM probe, container image scan, and TypeScript AST taint SAST. See [docs/MCP_SERVER.md](./docs/MCP_SERVER.md), [server/src/mcp/README.md](./server/src/mcp/README.md), [docs/GITHUB_PR_GATE.md](./docs/GITHUB_PR_GATE.md), [docs/DEPENDENCY_REACHABILITY.md](./docs/DEPENDENCY_REACHABILITY.md), [docs/SUPPLY_CHAIN_AND_POLYGLOT_SAST.md](./docs/SUPPLY_CHAIN_AND_POLYGLOT_SAST.md), and [docs/CUSTOM_RULES_AND_CI_HARDENING.md](./docs/CUSTOM_RULES_AND_CI_HARDENING.md).
- **Authoritative Model Metadata & Runtime Limits (`models.dev`):** `server/src/llm/modelMetadataCatalog.ts` syncs `https://models.dev/api.json` (`330+` providers, `10,900+` models, 6h background cache, `GET /api/llm/catalog/status`, `POST /api/llm/catalog/refresh`) and learns exact provider-enforced serving limits from HTTP overflow errors (`400`/`413`/`422`) with strict precedence: `provider-reported` > `runtime-learned` > `catalog` > `undisclosed`.
- **Server Security Hygiene:** `server/` upgraded to `diff@10.0.1` (`npm audit --audit-level=low` → **`0 vulnerabilities`**), `.github/CODEOWNERS` configured, and `X-Powered-By` disabled.

---

## 🔌 API Surface

| Method & Endpoint | Description |
| :--- | :--- |
| `GET /api/health` | Health status, version, `llmMode`, `liveClients`, and honest verification disclaimer |
| `GET /api/events` | Real-time Server-Sent Events stream (`connected`, `heartbeat`, `scan:saved`, `scan:deleted`, `scans:cleared`) |
| `GET /api/overview/stats` | Real scan KPIs, monthly totals, SQLite storage bytes, MCP status & 14-run trend series |
| `GET /api/github-app/status` / `repos` / `tree` / `file` | GitHub App installation status, repo picker, live tree, and binary-safe file preview (`500 KB` text / `8 MB` binary) |
| `GET /api/browser/status` / `POST /api/browser/scan` | Level 1 SSRF-safe HTTP/TLS security header auditor (`A–F` grade) & Level 2 mode status |
| `POST /api/admin/browser-mode` | Super Admin runtime toggle for Level 2 browser mode (logged to `audit_events`) |
| `GET /api/github/gh-status` / `GET /api/github/activity` | Local-only `gh` CLI detection (blocked in SaaS mode) & GraphQL contribution calendar heatmap |
| `GET /api/github/pulls` / `GET /api/github/actions/*` | GitHub PRs, workflows, runs, workflow dispatch & rerun |
| `POST /api/github/validate` / `GET /api/github/repos` | GitHub token validation + your repo list (token per-request, never stored) |
| `GET/POST/DELETE /api/workspace/projects` | Durable local workspace registry (tree + file preview when `GATELOOM_ALLOW_LOCAL_PATHS=1`; `defaultRoot: undefined`) |
| `GET /api/workspace/git-remote` | Read-only `origin` GitHub slug, branch, `dirty` status, `ghLogin`, and `accountMatches` check |
| `GET /api/composer/tools` | Live catalog of callable agent tools (`AGENT_TOOL_SCHEMAS`, count + category + description) |
| `POST /api/composer/stream` | Live SSE agent loop with structured `workspaceContext` and `linkedRepo` GitHub tool guardrail |
| `POST /api/composer/permission` | Interactive permission prompt resolution (`allow` / `always` / `deny`) for mutating tools |
| `POST /api/scans` | Run scan from GitHub `repoUrl` (+ optional token), opt-in `localPath`, or pasted `files[]` |
| `GET /api/scans` / `DELETE /api/scans` | Recent scan history (`gateloom.db` SQLite, tenant-isolated) + clear history |
| `GET /api/scans/:id` | Full run payload (chains, findings, graph, patch attempts, audit trail) |
| `GET /api/scans/:id/diff` | Download combined unified **`git diff`** |
| `GET /api/scans/:id/audit` | Download SHA-256 hash-chained **`audit.json`** receipt |
| `GET/POST /mcp` | Stateless Streamable HTTP MCP (`26` tools; per-user SHA-256 hashed `gl_mcp_...` bearer auth when `GATELOOM_REQUIRE_AUTH=1`, `tenant_id` isolation, `60/min` rate limit, metadata-only `mcp_tool_called` audit log; optional shared `GATELOOM_MCP_TOKEN` fallback) |
| `GET/POST/DELETE /api/auth/mcp-token` | Issue, rotate, inspect, or revoke the signed-in user's personal `gl_mcp_...` token (90-day expiry) |
| `GET /api/auth/sessions` · `DELETE /api/auth/sessions/:id` | List active devices & sessions (`client`, lightweight browser/OS label, no raw IP) and revoke any individual device |
| `POST /api/auth/logout-all` | Split sign-out: `{ keepMcp: true }` signs out browsers/apps while keeping MCP tokens alive; default revokes everything (Web, Electron, CLI, MCP) |

---

## 🆚 Honest Comparison vs. Existing Tools

> Full breakdown & how GateLoom complements each tool: [docs/COMPARISON.md](./docs/COMPARISON.md).

| Tool | Type | Focus | Cross-File (`workflow` ↔ `Dockerfile` ↔ `Compose`) | Re-Verified Patch Loop | SHA-256 Audit Receipt |
| :--- | :---: | :--- | :---: | :---: | :---: |
| **`gh` CLI** | OSS | GitHub remote control (PRs, Actions, repos) | No | No | No |
| **Zizmor** | OSS | Deep GitHub Actions SAST | No (workflows) | No | No |
| **actionlint** | OSS | GitHub Actions syntax & schema | No (workflows) | No | No |
| **Hadolint** | OSS | Dockerfile + ShellCheck linting | No (Dockerfiles) | No | No |
| **Trivy** | OSS | Image/dep CVEs, secrets & IaC | No (per-artifact) | No | No |
| **StepSecurity** | SaaS/OSS | CI hardening & runtime egress monitoring | No (CI/runtime) | Partial | No |
| **GitHub Autofix** | SaaS | AI fixes for CodeQL alerts | Source CodeQL | Partial | No |
| **GateLoom** | OSS (Apache-2.0) | **Cross-file CI/CD ↔ container verification** | **Yes (`CF-001`–`CF-003`)** | **Yes (in-memory)** | **Yes** |

---

## ⚖️ Prior-Art Honesty & Disclosures

<table>
  <tr>
    <th>Category</th>
    <th>Details</th>
  </tr>
  <tr>
    <td><strong>Prior Art Acknowledgment</strong></td>
    <td>Single-file CI/CD scanners &amp; autofixers already exist: <a href="https://zizmor.sh/">Zizmor</a>, <a href="https://www.stepsecurity.io/">StepSecurity</a>, and <a href="https://docs.github.com/en/code-security/concepts/code-scanning/autofix-for-code-scanning">GitHub Code Scanning Autofix</a>. Gateloom focuses on <strong>cross-file workflow ↔ Dockerfile correlation</strong>, deterministic re-verification, and SHA-256 audit receipts.</td>
  </tr>
  <tr>
    <td><strong>Third-Party Packages</strong></td>
    <td><code>express</code>, <code>cors</code>, <code>yaml</code> (AST <code>LineCounter</code>), <code>diff</code>, <code>react</code>, <code>react-dom</code>, <code>@xyflow/react</code>, <code>lucide-react</code>, <code>vite</code>, <code>typescript</code>.</td>
  </tr>
  <tr>
    <td><strong>Optional LLM API</strong></td>
    <td>Any OpenAI-compatible endpoint via <code>.env</code> (advisory only; runs cleanly in <code>deterministic_fallback</code> with zero key).</td>
  </tr>
  <tr>
    <td><strong>No Untrusted Code Execution</strong></td>
    <td>Fetches &amp; parses configuration files statically via GitHub's public REST API. Never clones or executes repo code.</td>
  </tr>
  <tr>
    <td><strong>Fresh Build &amp; Stack Note</strong></td>
    <td>All core code written fresh inside the Dec 2026 submission window. Implemented in TypeScript/Node 22 because <code>rustc</code>/<code>cargo</code> were unavailable in the build environment.</td>
  </tr>
</table>

---

## 🌲 Repository Tree

```
Gateloom/
├── AGENTS.md                  # standing orders (git protocol, standards, read-only references)
├── README.md / CHANGELOG.md / LICENSE / SECURITY.md / CONTRIBUTING.md
├── assets/                    # brand SVGs (logo, banner, architecture) + devpost/, youtube/, videos/ (SRT/docs)
├── desktop/                   # Electron shell (main.cjs, preload.cjs, packaging config)
├── docs/                      # architecture, requirements, plans, engineering standards
├── scripts/                   # third-party notices generator
├── server/
│   ├── src/
│   │   ├── index.ts / app.ts / env.ts / config.ts / types.ts
│   │   ├── auth/              # authCrypto, authDb, payloadCrypto (enc:v2:), quotas
│   │   ├── browser/           # browserScanner (SSRF-safe headers), browserActions (headless)
│   │   ├── github/            # github, githubApp, githubApi, githubOpsApi, githubPowerOps, githubPrGate, ghCli
│   │   ├── llm/               # llmDiscovery, modelMetadataCatalog (models.dev sync + learned limits)
│   │   ├── core/              # pipeline, store, composerSessionsDb, audit, events, middleware, workspaceRegistry, fileMime, demos
│   │   ├── agents/            # supervisor/subagent runner + bounded concurrency
│   │   ├── cli/               # index.ts + auth/ + commands/ (incl. update.ts) + tui/
│   │   ├── composer/          # autonomous SSE agent (54 tools), subagents, OpenUI Lang, compaction, spill store, Anthropic SSE
│   │   ├── graph/             # cross-file chains + blast-radius graph builder
│   │   ├── mcp/               # MCP server (stdio + Streamable HTTP /mcp)
│   │   ├── patcher/           # deterministic patchers + 2-attempt verify loop
│   │   ├── providers/         # LLM provider layer (OpenAI-compatible + deterministic fallback)
│   │   ├── routes/            # auth, githubApp, integrations, workspace, browser, composerSessions
│   │   ├── scanner/           # index/shared/categories/universal + ci-containers/ + sast/ + supply-chain/ + posture/
│   │   └── tools/             # typed tool registry used by the pipeline
│   └── test/                  # 294 node:test suites (unit, integration, E2E)
├── site/                      # standalone marketing site (gateloom.averqel.com) + auto OS/arch Download page
└── web/
    ├── src/
    │   ├── App.tsx / main.tsx / desktop.d.ts
    │   ├── api/               # api.ts, apiTypes.ts, composerSessionsApi.ts
    │   ├── hooks/             # useComposerQueue, useLiveEvents, usePanelResize, useWorkspaceFiles
    │   ├── lib/               # composerSessions, contextStats, messageExport, modelCatalog, rightSidebarUtils, settings
    │   ├── styles/            # styles.css, results.css
    │   ├── openui/            # @openuidev/react-lang renderer + 28 dark-mode components
    │   └── components/        # admin/, auth/, composer/, dock/, graph/, layout/, overview/, preview/, security/, settings/, sidebar/, ui/
    └── test/                  # composer/, sidebar/, overview/, core/, components/ (106 Vitest tests)
```
Every folder carries its own README. Engineering standard (≤250-line files, one responsibility per
file/folder, build+test gate before commit): [docs/ENGINEERING.md](./docs/ENGINEERING.md).

---

## 📚 Documentation Map

| Document | Purpose |
| :--- | :--- |
| [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) | Auto-generated dependency & license notices (`scripts/generate-third-party-notices.mjs`) |
| [SECURITY.md](./SECURITY.md) | Implemented security boundaries, honest limitations & reporting policy |
| [CONTRIBUTING.md](./CONTRIBUTING.md) | Local dev, test, build & contribution guidelines |
| [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) | Conduct & integrity standards |
| [CHANGELOG.md](./CHANGELOG.md) | Release index & per-version notes (`changelog/v0.1.0.md`–`v0.95.0.md` + automated `release.yml`) |
| [LICENSE](./LICENSE) | Apache License 2.0 |
| [HACKATHON_RULES.md](./HACKATHON_RULES.md) | Official rules, deadlines, judging weights & compliance checklist |
| [docs/IDEA_AND_VISION.md](./docs/IDEA_AND_VISION.md) | Problem framing, prior-art positioning & v0.1 honest limits |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | System architecture, Mermaid diagram, rules, schema & API |
| [docs/BENCHMARKS.md](./docs/BENCHMARKS.md) | Real measured benchmarks (`cf198b1`): API `2.19–3.55 ms`, sample Next.js/TS repo, reachability `75%` cut, tarballs, Trivy, `huggingface.co`, SSRF |
| [docs/CUSTOM_RULES_AND_CI_HARDENING.md](./docs/CUSTOM_RULES_AND_CI_HARDENING.md) | Custom `.gateloom/rules.yml` org policy DSL & CI runner hardening / egress generator |
| [docs/SUPPLY_CHAIN_AND_POLYGLOT_SAST.md](./docs/SUPPLY_CHAIN_AND_POLYGLOT_SAST.md) | Pre-advisory supply-chain behavioral analysis & polyglot SAST (TS/JS, Python, Go, Java, Rust, C/C++) |
| [docs/DEPENDENCY_REACHABILITY.md](./docs/DEPENDENCY_REACHABILITY.md) | AST-based dependency reachability analysis for `OSV-CVE` findings (JS/TS, Python, Go) |
| [docs/GITHUB_PR_GATE.md](./docs/GITHUB_PR_GATE.md) | Native GitHub PR Gate / Check Runs with inline diff annotations, delta filtering & sticky comments |
| [docs/POWER_USER_SECURITY_SUITE.md](./docs/POWER_USER_SECURITY_SUITE.md) | Full-tree adaptive scanner, 6-lockfile OSV.dev, AST taint SAST, image scan, runtime/CSPM probe, SARIF 2.1.0 & benchmark |
| [docs/OPENUI_LANG.md](./docs/OPENUI_LANG.md) | Real-time OpenUI Lang streaming dashboard renderer (`28` components) & Composer integration |
| [docs/COMPOSER_AND_WORKSPACE.md](./docs/COMPOSER_AND_WORKSPACE.md) | `GitHub ↔ Local` toggle, structured `workspaceContext`, `linkedRepo` guardrail, streaming agent loop & TUI parity |
| [docs/AUTH_AND_SAAS.md](./docs/AUTH_AND_SAAS.md) | Dual-mode Offline vs. Cloud GitHub OAuth, 4-table SQLite schema, `gateloom://` deep link & Super Admin API |
| [docs/COMPARISON.md](./docs/COMPARISON.md) | Honest comparison vs. `gh`, Zizmor, actionlint, Hadolint, Trivy, StepSecurity & GitHub Autofix |
| [docs/DESKTOP_AND_INSTALLERS.md](./docs/DESKTOP_AND_INSTALLERS.md) | Custom frameless title bar, OS data/cache/keychain storage, Windows NSIS `PATH` installer & unsigned cross-OS matrix |
| [docs/REQUIREMENTS.md](./docs/REQUIREMENTS.md) | Deliverables, rubric alignment (`35/25/25/15`) & security constraints |
| [docs/IMPLEMENTATION_PLAN.md](./docs/IMPLEMENTATION_PLAN.md) | Dec 28–31 build plan, testing gates & demo script |

<p align="center">
  <img src="./assets/logo.svg" alt="Gateloom" width="44" height="44" /><br/>
  <sub>Built for the <strong>Zyrelyx Global AI Hackathon</strong> · December 2026</sub>
</p>
