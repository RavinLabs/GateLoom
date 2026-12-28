# Gateloom

> **Autonomous CI/CD & Container Security Graph + Verified Auto-Patcher.**

Built fresh in **Full-Stack TypeScript** (**Node.js 22**, **Express**, **`yaml` AST `LineCounter`**, **React + Vite + `@xyflow/react`**) for the **Zyrelyx Global AI Hackathon** (submission window: Dec 1 – Dec 31, 2026).

---

## What It Does (Zero Setup, Real Repos Today)

Paste **any public GitHub repository URL** (or upload/paste a `Dockerfile`, `docker-compose.yml`, or `.github/workflows/*.yml`).

A **multi-step agent pipeline with a deterministic verifier**:
1. **Ingest & Cross-File Graph** — Fetches `.github/workflows/*.yml` and `Dockerfile` (plus optional `docker-compose*.yml`) safely via GitHub's public REST API (never executes untrusted code) and builds a **joined cross-file risk graph** linking workflow triggers, permissions, build-args/secrets, and image/runtime directives.
2. **Deterministic Rule & Context Engine** — Uses a **span/line-aware parser** to flag documented security misconfigurations with exact line numbers and apply **deterministic context rules** (explicit allowlist exceptions, e.g., `127.0.0.1`-only dev override). The LLM can explain and advise on risk, **never** silently suppress a deterministic rule hit.
3. **Advisor & Patch Proposer** — Explains *how* findings chain across files (where single-file tools like separate workflow/Dockerfile checks are harder to correlate) and proposes minimal reviewable patches. Never invents Docker registry digests or Action commit SHAs — items requiring unavailable external SHAs/digests are marked **`manual_review`**.
4. **Deterministic Re-Verify Loop & Audit Trail** — Re-parses patched content in memory and re-runs the rules (bounded retry if syntax breaks or a new rule triggers), outputs a downloadable unified **`git diff`**, and writes a **SHA-256 hash-chained audit receipt**.

> **Honest Verification Scope:** Re-verification proves *syntax valid + targeted rule cleared + no new configured rule triggered*. It does **not** prove the application still runs correctly or that the entire system is secure.

---

## Why Gateloom Instead of Ripple AI

We evaluated **Ripple AI** (cross-system shift ↔ university lab swaps) and dropped it because:
- Tools like **Microsoft Teams Shifts**, **Deputy**, and **Section Swap** already cover single-system swaps.
- Real-world deployment would require *both* a university and a separate employer to integrate private APIs.

**Gateloom** works **today** with **zero institutional partnerships** on real public GitHub repos every developer, student, startup, and DevOps team ships.

---

## Quick Start (No Docker Required)

```bash
cd "Gateloom/server"
npm install && npm test        # Builds & runs 5 automated tests
npm start                      # Serves API + built React UI on http://localhost:8787
```

*(To rebuild the frontend after edits: `cd "Gateloom/web" && npm install && npm run build`.)*

Docker is **optional** — [Gateloom/Dockerfile](./Gateloom/Dockerfile) is included for reproducible single-container cloud deployment (Render / Fly.io / Railway).

---

## Honest Scope & Disclosures

- **Fresh Build:** All core application code, parsers, cross-file correlator, patch verifier, audit chain, and UI are written from scratch inside the active submission window ending **December 31, 2026**.
- **Stack Choice:** Implemented in TypeScript/Node 22 (rather than the originally sketched Rust stack) because `rustc`/`cargo` were not installed in the build environment, enabling fast verified delivery before the Dec 31 deadline.
- **Third-Party Open-Source Packages:**
  - Server: `express`, `cors`, `yaml` (span/line-aware YAML AST), `diff` (unified diff generation), `typescript`
  - Web: `react`, `react-dom`, `@xyflow/react` (React Flow), `lucide-react`, `vite`, `@vitejs/plugin-react`, `typescript`
  - Optional LLM API: Any OpenAI-compatible endpoint configured via `.env` (runs cleanly in `deterministic_fallback` mode with zero API key)
- **Prior Art Acknowledgment:** Single-file CI/CD scanners and autofixers already exist (e.g., [Zizmor](https://zizmor.sh/), [StepSecurity](https://www.stepsecurity.io/), [GitHub Code Scanning Autofix](https://docs.github.com/en/code-security/concepts/code-scanning/autofix-for-code-scanning)). Gateloom focuses specifically on **cross-file correlation** (`.github/workflows/*.yml` ↔ `Dockerfile` + optional `docker-compose*.yml`), deterministic re-verification, and SHA-256 audit receipts.
- **No Untrusted Code Execution:** Gateloom only reads and parses configuration files statically — it never clones or executes arbitrary repository code.
- **Prize Wording Note:** Devpost labels 1st place as "$7,000 in cash," while the accompanying description mentions Adaption Labs credits of "$1,750 per team member (up to 4 members)." Verify directly with the organizer.

---

## Documentation Map

| Document | Purpose |
| :--- | :--- |
| [HACKATHON_RULES.md](./HACKATHON_RULES.md) | Official rules, deadlines, judging weights, and compliance checklist |
| [docs/UPGRADE_PLAN.md](./docs/UPGRADE_PLAN.md) | Full build plan: agentic backend, LLM provider layer, frontend shell, milestones M0–M7 |
| [docs/ENGINEERING.md](./docs/ENGINEERING.md) | Engineering standards: file-size limits, folder tree, typing, tests, commit protocol |
| [docs/IDEA_AND_VISION.md](./docs/IDEA_AND_VISION.md) | Problem statement, why we dropped Ripple AI, real users, and product scope |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | TypeScript architecture, rule catalog, API surface |
| [docs/REQUIREMENTS.md](./docs/REQUIREMENTS.md) | Deliverables, judging rubric alignment, functional & security requirements |
| [docs/IMPLEMENTATION_PLAN.md](./docs/IMPLEMENTATION_PLAN.md) | Dec 28–31 build schedule, test gates, Docker deploy, and demo video script |

Every folder also carries its own `README.md` (server, scanner, patcher, graph, test, web, components) describing contents and local rules.
