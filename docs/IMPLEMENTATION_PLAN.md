# Gateloom — Implementation Plan (Dec 28 – Dec 31, 2026)

## Timeline

Current start: **December 28, 2026 (05:13 CET)**  
Deadline: **December 31, 2026** *(indexed as 7:15 AM PST / 16:15 CET — confirm exact cutoff on Devpost)*  
Working budget: **~3.4 days**

---

## Day 1 — Dec 28: Rust Backend Core, Rules, Verifier & Tests

- [ ] Initialize fresh git repo (`main`) and clean `.gitignore` (`.env`, `target/`, `node_modules/`, `*.db*`).
- [ ] Scaffold `backend/` Rust crate (`axum`, `tokio`, `serde`, `serde_json`, `serde_yaml`, `sqlx` SQLite, `reqwest`, `sha2`, `uuid`, `chrono`, `tower-http`, `tracing`, `similar` for unified diff).
- [ ] Build `domain.rs`, `audit.rs` (SHA-256 chain), `db.rs` (SQLite schema + history), `demos.rs` (3 realistic configs including an intentional false-positive case).
- [ ] Build `scanner.rs` (all `Dockerfile`, `docker-compose.yml`, and `.github/workflows/*.yml` deterministic rules with exact line numbers).
- [ ] Build `graph.rs` (blast-radius graph builder: nodes + edges + risk annotations).
- [ ] Build `github.rs` (safe public GitHub REST config fetcher — strict owner/repo validation, size/count caps).
- [ ] Build `llm.rs` (OpenAI-compatible client + deterministic patch/skeptic fallback).
- [ ] Build `pipeline.rs` (4-agent flow + Skeptic + bounded Patch & Re-Verify retry loop + regression detection).
- [ ] Write & run `cargo test` covering: rule detection, Skeptic false-positive rejection, patch syntax + fix + regression re-verification, unified diff output, SHA-256 chain verification, and GitHub URL validation.

---

## Day 2 — Dec 29: Axum API, SSE Streaming & React Flow UI

- [ ] Build `api.rs` (all REST routes, SSE live event stream, `/diff`, `/audit`, static frontend serving).
- [ ] Verify backend endpoints live via `curl`.
- [ ] Scaffold `frontend/` (`React + TypeScript + Vite + @xyflow/react + lucide-react`).
- [ ] Build clean, high-signal dark-mode UI:
  - Input bar: paste any public GitHub repo URL, paste config text, or click 1 of 3 demo presets
  - Interactive **React Flow Blast-Radius Graph** (`vulnerable` → `rejected_fp` → `verified_fixed`)
  - Live **SSE Agent Trace Feed** (ingest → scan → skeptic → patch attempt → re-verify)
  - Side-by-side **Findings & Patch Proof** cards with unified `git diff` viewer
  - **Download `git diff`**, **Download Audit JSON**, **LLM mode badge**, and recent scan history sidebar
- [ ] End-to-end browser verification on all 3 demos + at least 1 real public GitHub repo.

---

## Day 3 — Dec 30: Docker, Live Deploy & Honest README

- [ ] Add multi-stage `Dockerfile`, `.dockerignore`, and `.env.example`.
- [ ] Build and smoke-test Docker container locally.
- [ ] Push clean brand-new GitHub repository (with full third-party disclosures & verified test counts).
- [ ] Deploy live to **Render / Fly.io / Railway** and verify the public URL end-to-end.
- [ ] Update `README.md` with live URL, architecture overview, and real observed test results.

---

## Day 4 — Dec 31: Demo Video & Submission (Before Cutoff)

- [ ] Record tight **2–3 minute technical walkthrough video**:
  1. **0:00–0:20:** The problem (noisy scanners, broken LLM YAML fixes).
  2. **0:20–1:00:** Run scan on a real public GitHub repo + demo target → show live blast-radius graph & SSE trace.
  3. **1:00–1:40:** Show Skeptic rejecting a false positive + Patch & Re-Verify loop proving syntax valid, rule cleared, and zero regressions.
  4. **1:40–2:10:** Download verified `git diff` and SHA-256 audit receipt.
  5. **2:10–2:30:** Quick architecture glance (Rust deterministic verifier, LLM boundary, no untrusted code execution).
- [ ] Final Devpost checklist: live URL, public repo, video link, architecture write-up, third-party disclosures.
- [ ] Submit with at least 2 hours buffer before cutoff.
