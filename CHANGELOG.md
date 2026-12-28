# Changelog

All notable changes to **Gateloom** are documented here.

## [0.1.0] - 2026-12-28

### Added
- **Static cross-file analysis engine** (`server/src/`):
  - Span/line-aware YAML AST parsing (`yaml` `LineCounter`) for GitHub Actions workflows and Docker Compose files.
  - Line-anchored `Dockerfile` parser and rule checks (`DF-001`–`DF-006`).
  - Cross-file correlation chains: `CF-001` (workflow secret build-arg → Dockerfile `ARG`/`ENV`), `CF-002` (over-privileged CI → `root` container), and `CF-003` (workflow script injection → container build).
  - Deterministic context rule (`CTX-LOCAL-DEV`) for `127.0.0.1`-only DB ports in dev/override compose files.
  - Closed-loop deterministic patch generator and in-memory re-parse / re-scan verifier with `manual_review` guardrails for external SHAs/digests and architecture-sensitive rules.
  - Unified `git diff` generation (`diff`) and SHA-256 hash-chained audit receipt (`node:crypto`).
  - Safe public GitHub REST configuration fetcher (`https://github.com/<owner>/<repo>` allowlist, static only).
  - Optional advisory-only OpenAI-compatible LLM enhancer with `deterministic_fallback`.
  - Express HTTP API + JSON run history (`server/data/runs.json`).
- **Web dashboard** (`web/`):
  - React 18 + TypeScript + Vite UI with `@xyflow/react` blast-radius graph, cross-file chain cards, findings list, unified diff view, `.diff` / `audit.json` downloads, and custom SVG branding (`assets/logo.svg`, `assets/banner.svg`, `assets/architecture-3d.svg`).
- **Deployment & Engineering Docs:**
  - Multi-stage non-root `Dockerfile`, `.dockerignore`, `.env.example`, `LICENSE`, `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, and `scripts/generate-third-party-notices.mjs`.

### Verified
- `cd server && npm test`: `5/5` tests passed.
- `cd web && npm run build`: `tsc --noEmit && vite build` passed with 0 errors.
