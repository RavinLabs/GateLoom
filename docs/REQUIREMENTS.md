# Gateloom — Requirements & Rubric Alignment

## 1. Mandatory Hackathon Deliverables

- [ ] **Working Build & Live Deployment:** Public URL where judges can run real scans on any public GitHub repo URL, their connected GitHub repos, a local workspace (local server), or pasted config files.
- [ ] **Source Code / Repository Access:** Fresh public GitHub repo created inside Dec 28–31, 2026 with modular TypeScript/Node 22 + React code, automated tests, and full third-party disclosures.
- [ ] **Technical Walkthrough Video:** 2–3 minute end-to-end demo showing: real config scan → blast-radius graph → deterministic context rule handling a benign case → Patch & Re-Verify loop (including a real pass/retry proof) → downloadable `git diff` & SHA-256 receipt.
- [ ] **Architecture & Setup Summary:** Clear `README.md` + Devpost write-up detailing design, rule set, LLM/fallback handling, security boundaries, and local/Docker setup.

---

## 2. Official Judging Criteria Alignment

| Criterion | Weight | How Gateloom Satisfies It |
| :--- | :---: | :--- |
| **Technical Architecture** | **35%** | Concurrent Node 22 multi-agent pipeline, deterministic YAML/Dockerfile parsers & rule engine, bounded patch/re-verify retry loop, multi-tenant SQLite (`node:sqlite`, WAL mode) persistence, SSE live stream, SHA-256 audit chain, Origin guard & rate limiter. |
| **Innovation** | **25%** | Closed-loop **Detect → Challenge False Positives → Patch → Re-Parse & Re-Verify** combined with an interactive **permission & exposure blast-radius graph** (never trusts raw LLM output). |
| **Real-World Utility** | **25%** | Zero institutional partnerships needed. Works **today** on real public GitHub repos, `Dockerfile`, `docker-compose.yml`, and `.github/workflows/*.yml`, producing ready-to-apply `git diff` patches. |
| **Execution & Demo** | **15%** | Zero signup friction, real GitHub repo/local workspace scan in seconds, React Flow blast-radius graph, live agent trace (swarm panel + audit), clear Before → After proof, downloadable diff & audit JSON. |

---

## 3. Functional Requirements

### FR-1: Safe Multi-Source Input
- Accept:
  1. **Public GitHub repo URL** (`https://github.com/owner/repo`) — fetches *only* `Dockerfile*`, `docker-compose*.yml/yaml`, and `.github/workflows/*.yml/yaml` via GitHub REST API (bounded file count & size limits; handles 404/rate-limit cleanly).
  2. **Direct paste / file upload** for any single or multi-file config set.
  3. **Real-repo verification:** scans run against actual public/connected repos and local workspaces; misconfigured fixtures exist only in the automated test suite (including a benign localhost case for the deterministic context rule).

### FR-2: Deterministic Rule Scanner + Line Citations
- Every finding must include: `rule_id`, `severity`, `file_path`, `line_number`, verbatim `snippet`, and plain-English explanation.
- Zero hallucinated line numbers or invented files.

### FR-3: Blast-Radius Graph
- Build typed nodes (`repository`, `workflow`, `job`, `action`, `service`, `port`, `secret`, `finding`) and directed edges (`triggers`, `uses`, `exposes`, `grants`, `risk_at`).
- Update node/edge states dynamically after verified fixes (`vulnerable` → `verified_fixed` or `rejected_fp`).

### FR-4: Skeptic Verifier Agent
- Reviews every rule hit against surrounding context lines.
- Outputs `VERIFIED` or `REJECTED` with grounded reasoning.
- Never silently drops findings — rejected items stay visible in the audit log and UI.

### FR-5: Closed-Loop Patch & Re-Verify Engine
- Generates minimal patched file content (via LLM when configured, with deterministic safe patchers as fallback).
- **Deterministically checks every patched file in Rust:**
  1. Valid syntax (`serde_yaml` for YAML, structural checks for `Dockerfile`).
  2. Original `rule_id` no longer triggers on the patched file.
  3. Zero new rules triggered (`new_regressions_count == 0`).
- Retries up to a bounded limit (e.g., 2 attempts) if verification fails; if still failing, honestly marks `manual_review` instead of faking success.

### FR-6: Outputs & Audit Trail
- Downloadable combined unified **`git diff`** (`GET /api/scans/:id/diff`).
- Downloadable **SHA-256 hash-chained audit receipt JSON** (`GET /api/scans/:id/audit`).
- Persistent scan history in SQLite so judges can reload completed runs.

---

## 4. Non-Functional & Security Requirements

- **No Untrusted Code Execution:** Never execute repo scripts, Docker builds, or shell commands from user input.
- **No SSRF / Arbitrary URL Fetch:** Only allow `https://github.com/<owner>/<repo>` parsed strictly for GitHub API calls (no arbitrary URLs).
- **Secret Hygiene:** Never commit `.env`, API keys, or tokens. Provide `.env.example` only.
- **Graceful Degradation:** Works cleanly in both `live_llm` mode and `deterministic_fallback` mode (explicitly shown in UI and `/api/health`).
- **Deterministic Context Rules (Suppressions):** Never allow the LLM to silently reject/suppress a deterministic security rule hit. Only explicit, inspectable deterministic context rules (e.g., `127.0.0.1`-only binding in a dev/override file) may downgrade/exclude a finding, with the exact reason logged. The LLM only **explains** context, prioritizes risk, and drafts patches.
- **Line Numbers:** Use a **span/line-aware parser** (e.g., `yaml` AST `LineCounter` in TypeScript/Node, or `saphyr` / line-oriented scanning with parser validation in Rust) — never assume plain `serde_yaml::Value` preserves line numbers.
- **Patch Honesty:** Never fabricate Docker registry digests (`@sha256:...`) or Action commit SHAs. Flag patches that require unavailable external digests/SHAs as **`manual_review`**, and note explicitly that re-verification proves *syntax valid + rule cleared + no new configured rule triggered*, **not** *"app still works"* or *"whole system secure."*
- **Automated Tests:** Real unit & integration tests verifying every rule family, false-positive rejection, patch re-verification (pass & regression catch), unified diff generation, and SHA-256 chain integrity.
- **Single-Container Deploy:** Clean multi-stage `Dockerfile` running locally and on Render / Fly.io / Railway.
