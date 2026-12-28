# Gateloom — Technical Architecture

## 1. Design Principle: LLM Proposes, Rust Verifies

| Responsibility | Owner |
| :--- | :--- |
| Fetch config files safely from GitHub API (no code execution) | **Rust (`reqwest`)** |
| Parse `Dockerfile`, `docker-compose.yml`, `.github/workflows/*.yml` | **Rust** (deterministic parsers) |
| Run documented security/misconfiguration rules with exact line numbers | **Rust** (deterministic rule engine) |
| Build permission/exposure blast-radius graph (nodes + edges) | **Rust** |
| Contextualize risk, challenge false positives (Skeptic), draft minimal patches | **LLM** (+ deterministic patch fallback) |
| Apply patch in memory, **re-parse syntax**, and **re-scan for fixes & regressions** | **Rust** (closed-loop verifier) |
| Generate unified `git diff` & SHA-256 hash-chained audit receipt | **Rust** |

---

## 2. Multi-Agent Pipeline & Closed-Loop Verification

```mermaid
flowchart TD
    IN["Input: Public GitHub Repo URL or Uploaded Configs"] --> ING["1. Ingest Agent (GitHub API / File Parser)"]
    ING --> GRAPH["Build Exposure & Permission Graph"]
    GRAPH --> SCAN["2. Deterministic Rust Rule Scanner"]
    SCAN --> SKEP["3. Skeptic Verifier Agent (line-anchored context check)"]
    SKEP -->|"Rejected (false positive)"| LOG["Audit Log (SHA-256 chained)"]
    SKEP -->|"Verified findings"| PATCH["4. Patch Agent (minimal safe diff)"]
    PATCH --> REVAL["Deterministic Re-Parse & Re-Scan in Rust"]
    REVAL -->|"Failed & retries left"| PATCH
    REVAL -->|"Passed (fixed, no regressions)"| OUT["Verified git diff + Before/After Graph + Audit Receipt"]
    REVAL -->|"Retries exhausted"| MANUAL["Flagged for Manual Review (honest failure state)"]
```

---

## 3. Actual Tech Stack (v0.1 Implemented)

> *Note: Updated from the initial Rust sketch to Full-Stack TypeScript (Node 22) because `rustc`/`cargo` were not installed in the build environment.*

| Layer | Technology | Role |
| :--- | :--- | :--- |
| Backend & Pipeline | **Node.js 22, TypeScript, Express** | REST API, static SPA serving, safe GitHub REST fetch (`fetch`) |
| YAML / Parsing | **`yaml` (AST `LineCounter`)** + custom `Dockerfile` parser | Exact line numbers + syntax validation |
| Patch Diffing | **`diff` (`createTwoFilesPatch`)** | Standard unified `git diff` output |
| Persistence | JSON run store (`server/data/runs.json`) | Recent scan history with zero native C++ addons |
| Integrity Hashing | Node built-in **`crypto` (`sha256`)** | Tamper-evident hash-chained audit receipt |
| LLM Advisor | Optional OpenAI-compatible HTTP API | Advisory-only explanations (`deterministic_fallback` if unset) |
| Frontend | **React 18, TypeScript, Vite** | Clean dark-mode dashboard, findings, unified diff, audit feed |
| Blast-Radius Graph | **`@xyflow/react` (React Flow)** | Interactive graph linking files, cross-file chains & findings |
| Deployment | Optional multi-stage **`Dockerfile`** | Runs directly via `npm start` or inside one Docker container |

---

## 4. Curated Rule Engine (Deterministic, High-Signal)

### `Dockerfile` Rules
- `DF-001` (**High**): Running as `root` (no non-root `USER` instruction)
- `DF-002` (**Medium**): Unpinned base image tag (`:latest` or no tag/digest)
- `DF-003` (**Critical**): Potential secret/token baked into `ENV` or `ARG`
- `DF-004` (**Medium**): `ADD` used with remote URL instead of verified `COPY`/checksum
- `DF-005` (**Low**): Missing `HEALTHCHECK` instruction
- `DF-006` (**Medium**): World-writable permissions (`chmod 777`)

### `docker-compose*.yml` Rules
- `DC-001` (**Critical**): `privileged: true` enabled on container
- `DC-002` (**Critical**): Docker socket mounted (`/var/run/docker.sock`)
- `DC-003` (**Critical**): Hardcoded password/secret/API key in `environment`
- `DC-004` (**High**): Service port bound to `0.0.0.0` for database/cache ports (e.g., 5432, 3306, 6379, 27017)
- `DC-005` (**Medium**): Unpinned container image (`:latest` or missing tag)
- `DC-006` (**Medium**): Missing `security_opt: ["no-new-privileges:true"]`

### `.github/workflows/*.yml` Rules
- `GH-001` (**High**): Missing top-level `permissions:` block (defaults overly broad)
- `GH-002` (**Critical**): `permissions: write-all` or broad write permissions
- `GH-003` (**High**): `pull_request_target` combined with explicit ref checkout risk
- `GH-004` (**High**): Potential script injection (`${{ github.event.issue.title }}` / `head.ref` / `comment.body` inside `run:`)
- `GH-005` (**Medium**): Unpinned third-party action (tag/branch instead of commit SHA — note honest patch warning when exact SHA isn't fetched)
- `GH-006` (**Critical**): Potential hardcoded secret/token literal in workflow env/run

---

## 5. Planned SQLite Schema

- `scan_runs` — id, source_type (`github` | `paste` | `demo`), source_ref, status, llm_mode, created_at, completed_at
- `scanned_files` — id, run_id, path, file_kind (`dockerfile` | `compose` | `workflow`), original_content, patched_content
- `findings` — id, run_id, file_id, rule_id, severity, line_number, snippet, title, status (`verified` | `rejected` | `fixed` | `manual_review`), skeptic_reason
- `patch_attempts` — id, finding_id, attempt_no, patch_summary, unified_diff, parse_ok, rule_fixed, new_regressions_count, verification_status
- `audit_events` — seq, run_id, stage, actor, message, payload_json, prev_hash, hash

---

## 6. Planned API Surface

| Method & Path | Description |
| :--- | :--- |
| `GET /api/health` | Health status + LLM mode (`live_llm` / `deterministic_fallback`) |
| `GET /api/demos` | 3 pre-loaded realistic config sets (`insecure-node-app`, `leaky-github-ci`, `exposed-compose-stack`) |
| `POST /api/scans` | Start a new scan from a public GitHub repo URL, pasted files, or demo preset |
| `GET /api/scans` | Recent scan history stored in SQLite |
| `GET /api/scans/:id` | Full run state: graph nodes/edges, findings, patches, verification proofs |
| `GET /api/scans/:id/events` | SSE live stream of every agent step, skeptic check, patch attempt & re-verification |
| `GET /api/scans/:id/diff` | Download combined unified `git diff` of all verified patches |
| `GET /api/scans/:id/audit` | Download SHA-256 hash-chained audit receipt JSON |

---

## 7. Planned Repository Layout

```text
Project Hacathon/
├── README.md
├── HACKATHON_RULES.md
├── docs/
│   ├── IDEA_AND_VISION.md
│   ├── ARCHITECTURE.md
│   ├── REQUIREMENTS.md
│   └── IMPLEMENTATION_PLAN.md
├── backend/                  # Fresh Rust crate (Axum + Tokio + SQLx)
│   ├── Cargo.toml
│   └── src/
│       ├── main.rs
│       ├── domain.rs         # Core typed models (files, findings, graph, patches, audits)
│       ├── db.rs             # SQLite schema, queries & history
│       ├── github.rs         # Safe public GitHub REST config fetcher (no code execution)
│       ├── scanner.rs        # Deterministic Dockerfile, Compose & GitHub Actions rules
│       ├── graph.rs          # Blast-radius & permission graph builder
│       ├── llm.rs            # OpenAI-compatible LLM client + deterministic fallback
│       ├── pipeline.rs       # 4-agent loop + Skeptic + bounded Patch/Re-Verify retries
│       ├── diff.rs           # Unified git diff generator
│       ├── audit.rs          # SHA-256 hash-chained audit trail
│       ├── demos.rs          # 3 realistic pre-loaded demo targets
│       └── api.rs            # Axum REST + SSE + static frontend serving
├── frontend/                 # React + TypeScript + Vite + @xyflow/react
│   ├── package.json
│   └── src/
│       ├── App.tsx
│       ├── api.ts
│       └── components/       # BlastRadiusGraph, FindingsList, DiffViewer, TraceFeed
├── Dockerfile                # Multi-stage single-container build
├── .dockerignore
└── .env.example
```
