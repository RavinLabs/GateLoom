# Changelog

All notable changes to **GateLoom** are documented here. Every metric below reflects real observed test and build outputs.

## [0.1.0] - 2026-12-28

### Added
- **Static cross-file analysis engine** (`server/src/`):
  - Span/line-aware YAML AST parsing (`yaml` `LineCounter`) for GitHub Actions workflows and Docker Compose files.
  - Line-anchored `Dockerfile` parser and rule checks (`DF-001`–`DF-006`).
  - Cross-file correlation chains: `CF-001` (workflow secret build-arg → Dockerfile `ARG`/`ENV`), `CF-002` (over-privileged CI → `root` container), and `CF-003` (workflow script injection → container build).
  - Deterministic context rule (`CTX-LOCAL-DEV`) for `127.0.0.1`-only DB ports in dev/override compose files.
  - Closed-loop deterministic patch generator and in-memory re-parse / re-scan verifier with `manual_review` guardrails for external SHAs/digests and architecture-sensitive rules.
  - Unified `git diff` generation (`diff`) and SHA-256 hash-chained audit receipt (`node:crypto`).
  - Safe GitHub REST & GraphQL integration (`gh` CLI auto-detection + optional browser token) covering config fetch, contribution heatmap (`/api/github/activity`), PRs, workflows, runs, dispatch & rerun.
  - Real-time **Server-Sent Events** event bus (`server/src/events.ts`, `GET /api/events`) broadcasting `scan:saved`, `scan:deleted`, and `scans:cleared` with automatic heartbeat.
  - Durable local `WorkspaceRegistry` (`/api/workspace/projects`) gated by `GATELOOM_ALLOW_LOCAL_PATHS=1`.
  - Stateless Streamable HTTP MCP endpoint (`/mcp`) + stdio MCP server (`server/src/mcp/`).
  - Optional advisory-only OpenAI-compatible LLM integration (31 provider presets in catalog, zero hardcoded default model, clean `deterministic_fallback`).
- **Web dashboard** (`web/`):
  - **Overview** dashboard with real GitHub contribution heatmap, recent scans, SVG findings breakdown donut, artifacts & `runs.json` storage meter, monthly totals, connected services (`gh` / MCP), and 14-run SVG trend chart.
  - **Blast-Radius Graph** (`@xyflow/react`) with explicit node handles for visible connecting edges, dark toggleable minimap, status filter pills, live search, edge-label toggle, JSON export, and click-to-inspect drawer.
  - **Audit Trail**, **Verified Patch Diff**, and **Right Sidebar Details** redesigns with stage filters, search, expandable `prevHash → hash` receipts, copy/download actions, and collapsible raw JSON.
  - **Keep-alive mounted views** in `App.tsx` (CSS `display: none` instead of unmounting) so in-flight Composer prompts, scans, filters, and unsaved Settings never reset or interrupt when switching pages.
  - **Scan Runs** moved into a single Right Sidebar tab (`runs`), removed duplicate `History` from Bottom Dock and duplicate cards from Start page.
  - **Smooth Bottom Dock animations** (height, opacity, chevron rotation; instant drag resizing).
  - **Expanded model capability catalog** (Nemotron, Grok, Kimi, GLM, MiniMax, Gemma 3, Phi-4, Qwen 3, GPT-4.1, and modality markers) + styled `ProviderPicker` dropdown + hover-card clipping fix + outside-click / `Escape` dismissal.
  - **Zero hardcoded `gpt-4o-mini` defaults or demo/sample references** in the UI or live `server/data/runs.json`.
- **Electron desktop app** (`desktop/`):
  - Embedded server (`ELECTRON_RUN_AS_NODE=1`), `GATELOOM_STATIC_DIR` & `GATELOOM_DATA_DIR`, single-instance lock, dark loading splash, native OS folder picker (`Ctrl+O`).
  - **System Tray background mode** (`Open GateLoom` / `Quit GateLoom Completely`).
  - **CLI / TUI pass-through** + cross-OS shims (`desktop/bin/gateloom`, `desktop/bin/gateloom.cmd`) + `.deb`/`.rpm` `afterInstall`/`afterRemove` symlink scripts + `Help → Install "gateloom" CLI Command…`.
  - Unsigned `electron-builder` packaging for Linux (`.deb`, `.rpm`, `.AppImage`), Windows (`.exe` NSIS + portable), and macOS (`.dmg`, `.zip`) across `x64` and `arm64`, plus GitHub Actions release workflow (`.github/workflows/desktop-release.yml`).
- **Full-screen multi-tab terminal TUI** (`server/src/cli/`):
  - Centered two-tone `GATELOOM` block wordmark home screen, seamless dark-slate 78-col prompt card (`withBg()`), top multi-session tab bar (`+`, `Ctrl+N`, `Ctrl+W`, `Alt+1–9`).
  - Complete GateLoom slash commands (single-`Enter` execution), 31-provider `/provider` picker, live `/models` discovery, `/thinking` effort selector, and `Ctrl+,` Settings overlay.
  - Full SGR mouse tracking (`tuiMouse.ts`) with `PassThrough` escape-sequence filtering before `readline` so raw coordinates never leak into the prompt.
- **Compliance & engineering docs:**
  - Upgraded `scripts/generate-third-party-notices.mjs` & regenerated `THIRD_PARTY_NOTICES.md` covering `server/`, `web/`, and `desktop/` (20 direct packages, lockfile counts `88 / 142 / 320`, real SPDX license summary).
  - Multi-stage non-root `Dockerfile`, `.dockerignore`, `LICENSE` (MIT), `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, and `HACKATHON_RULES.md`.

### Verified
- `cd server && npm test`: **87 / 87 passed** (`1592.49ms`, 0 failures)
- `cd web && npm run build`: `tsc --noEmit && vite build` passed (`2.35s`, 0 errors)
- `desktop/dist/GateLoom-0.1.0-linux-x86_64.AppImage`: built cleanly (`114 MB`, unsigned)
- `GET /api/health` & `GET /api/events`: live `HTTP 200`, SSE `event: connected`
- `desktop/bin/gateloom history`: returns real saved scans shared with Electron (`server/data/runs.json`)
