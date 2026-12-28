<p align="center">
  <img src="./assets/banner.svg" alt="Gateloom Banner" width="100%" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-v0.1.0-38bdf8?style=for-the-badge" alt="Version" />
  <img src="https://img.shields.io/badge/Node.js-22-339933?style=for-the-badge&logo=node.js&logoColor=white" alt="Node 22" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-3178c6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/React_Flow-12-22d3ee?style=for-the-badge" alt="React Flow" />
  <img src="https://img.shields.io/badge/tests-5%2F5_passing-10b981?style=for-the-badge" alt="Tests Passing" />
  <img src="https://img.shields.io/badge/execution-static_only-f59e0b?style=for-the-badge" alt="Static Only" />
</p>

<p align="center">
  <strong>Cross-file CI/CD &amp; container risk correlation — built fresh for the Zyrelyx Global AI Hackathon.</strong><br/>
  Links <code>.github/workflows/*.yml</code> ↔ <code>Dockerfile</code> (+ optional <code>docker-compose*.yml</code>), re-verifies patches deterministically, and seals a SHA-256 audit receipt.
</p>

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
| **Unit, Integration & E2E Tests** | `cd server && npm test` · `cd web && npm test` | **Server 110/110 passed** (unit + integration + e2e incl. spawned CLI/server binaries) · **Web 23/23 passed** (Vitest: catalog, settings, sessions, sidebar utils, context stats) |
| **Frontend Production Build** | `cd web && npm run build` | **`tsc --noEmit && vite build`** succeeded, 0 errors |
| **SVG Asset Validation** | XML parse (`assets/*.svg`, `web/dist/logo.svg`) | **4 / 4 valid SVGs** (`logo.svg` live `HTTP 200`) |
| **Live Real-Repo Scans** | `POST /api/scans` with real GitHub URLs | `RavinLabs/GateLoom`: 1 file, 0 findings (clean Dockerfile), audit valid · `facebook/react`: 6 workflow files, 0 findings, audit valid. Detection of misconfigurations is covered by the automated test fixtures (chains, verified fixes, manual-review paths). |

---

## 🚀 Quick Start (No Docker Required)

```bash
cd "server"
npm install && npm test        # Compiles TypeScript & runs all 5 automated tests
npm start                      # Serves API + built React UI on http://localhost:8787
```

*(Rebuild frontend after edits: `cd web && npm install && npm run build`.)*

### Optional: Docker Single-Container Deploy
```bash
docker build -t gateloom .
docker run -p 8787:8787 gateloom
```

### CLI & TUI (Windows + Linux — cmd / PowerShell / bash)

One Node codebase, no shell-specific scripts. Local mode runs the full pipeline in-process;
`--server <url>` (or `GATELOOM_URL`) connects to a running GateLoom server instead.

```bash
cd server && npm install && npm run gate -- --help
node dist/src/cli/index.js scan <path|https://github.com/owner/repo> [--json] [--tui] [--server <url>]
node dist/src/cli/index.js history | show <id> | export diff <id> -o fix.diff | doctor | serve
node dist/src/cli/index.js tui        # interactive terminal chat (VS Code terminal / Windows Terminal / bash): / commands, @ context, tab=effort, ctrl+m models, ctrl+, settings
```

Exit codes: `0` ok · `1` open critical/high findings or runtime error · `2` usage error.
`--json` makes every command scriptable by other tools; `--tui` opens an interactive
full-screen terminal UI (arrows/j/k, enter = details, q = quit).
See [server/src/cli/README.md](./server/src/cli/README.md).

### MCP Server & GitHub Connect

GateLoom also ships an **MCP server** (`cd server && npm run build && npm run mcp`) exposing
`gateloom_scan_repo`, `gateloom_scan_local`, `gateloom_list_scans`,
`gateloom_get_scan`, `gateloom_doctor` to any MCP client over stdio.
In the web app, the **My GitHub** workspace tab connects with a read-only token (stored only in
your browser session) to pick and scan your repositories including private ones; the **Local Path**
tab scans a workspace on the machine running the server (enable with `GATELOOM_ALLOW_LOCAL_PATHS=1`;
CLI/MCP scan your disk directly). The in-app **Settings** page covers profile/general preferences, provider presets with API-key entry, one-click model discovery + model selection (fast/strong routing), connection testing, and scan-history/settings deletion. See [server/src/mcp/README.md](./server/src/mcp/README.md) and the
in-app Integrations view for client config.

---

## 🔌 API Surface

| Method & Endpoint | Description |
| :--- | :--- |
| `GET /api/health` | Health status, version, `llmMode`, and honest verification disclaimer |
| `POST /api/github/validate` / `GET /api/github/repos` | GitHub token validation + your repo list (token per-request, never stored) |
| `POST /api/scans` | Run scan from GitHub `repoUrl` (+ optional token), opt-in `localPath`, or pasted `files[]` |
| `GET /api/scans` | Recent scan history (`server/data/runs.json`) |
| `GET /api/scans/:id` | Full run payload (chains, findings, graph, patch attempts, audit trail) |
| `GET /api/scans/:id/diff` | Download combined unified **`git diff`** |
| `GET /api/scans/:id/audit` | Download SHA-256 hash-chained **`audit.json`** receipt |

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
├── assets/                    # brand SVGs (logo, banner, architecture illustration)
├── desktop/                   # Electron shell (main.cjs, preload.cjs, packaging config)
├── docs/                      # architecture, requirements, plans, engineering standards
├── scripts/                   # third-party notices generator
├── server/
│   ├── src/
│   │   ├── agents/            # supervisor/subagent runner + bounded concurrency
│   │   ├── cli/               # gateloom CLI + full-screen chat TUI (settings, sessions, apply/undo)
│   │   ├── composer/          # natural-language intent parsing + execution
│   │   ├── graph/             # cross-file chains + blast-radius graph builder
│   │   ├── mcp/               # MCP server (stdio + shared protocol handler)
│   │   ├── patcher/           # deterministic patchers + 2-attempt verify loop
│   │   ├── providers/         # LLM provider layer (OpenAI-compatible + deterministic fallback)
│   │   ├── routes/            # integration routes (gh, LLM discovery, remote MCP HTTP)
│   │   ├── scanner/           # deterministic rules: workflow / Dockerfile / compose
│   │   ├── tools/             # typed tool registry used by the pipeline
│   │   ├── app.ts / pipeline.ts / config.ts / store.ts / audit.ts / github.ts / githubApi.ts / ghCli.ts / llmDiscovery.ts
│   │   └── types.ts
│   └── test/                  # node:test suites (rules, patcher, providers, CLI, MCP, sessions, TUI)
└── web/
    └── src/
        ├── components/        # dashboard views: Overview, Composer (+dock/picker), Findings, Graph, Diff, Audit, History, Settings, Integrations, right sidebar, bottom dock
        ├── api.ts / apiTypes.ts / settings.ts / modelCatalog.ts / composerSessions.ts / contextStats.ts / rightSidebarUtils.ts
        └── hooks: useWorkspaceFiles.ts, usePanelResize.ts, useGitHubConnection.ts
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
| [CHANGELOG.md](./CHANGELOG.md) | Accurate release history (`0.1.0`) |
| [LICENSE](./LICENSE) | MIT License |
| [HACKATHON_RULES.md](./HACKATHON_RULES.md) | Official rules, deadlines, judging weights & compliance checklist |
| [docs/IDEA_AND_VISION.md](./docs/IDEA_AND_VISION.md) | Problem framing, prior-art positioning & v0.1 honest limits |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | System architecture, Mermaid diagram, rules, schema & API |
| [docs/REQUIREMENTS.md](./docs/REQUIREMENTS.md) | Deliverables, rubric alignment (`35/25/25/15`) & security constraints |
| [docs/IMPLEMENTATION_PLAN.md](./docs/IMPLEMENTATION_PLAN.md) | Dec 28–31 build plan, testing gates & demo script |

<p align="center">
  <img src="./assets/logo.svg" alt="Gateloom" width="44" height="44" /><br/>
  <sub>Built for the <strong>Zyrelyx Global AI Hackathon</strong> · December 2026</sub>
</p>
