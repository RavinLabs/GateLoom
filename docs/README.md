# docs/

| Document | Purpose |
|---|---|
| `BENCHMARKS.md` | Published real-world timed benchmarks (API latency, GitHub scans, AST reachability, npm tarballs, Trivy images, live URL probes, SSRF blocks, commit `cf198b1`) |
| `UPGRADE_PLAN.md` | Full build plan: agentic backend, LLM providers, frontend shell, milestones M0–M7 |
| `CUSTOM_RULES_AND_CI_HARDENING.md` | Custom `.gateloom/rules.yml` org policy DSL and CI runner egress/tampering posture audit + Harden-Runner snippet generator |
| `SUPPLY_CHAIN_AND_POLYGLOT_SAST.md` | Pre-advisory supply-chain behavioral analysis (typosquats, install scripts, obfuscation, exfiltration) and polyglot SAST (TS/JS AST + Python, Go, Java, Rust, C/C++) |
| `DEPENDENCY_REACHABILITY.md` | AST-based dependency reachability analysis (`reachable` / `imported` / `unreachable` / `unknown`) for `OSV-CVE` findings across JS/TS, Python, and Go |
| `GITHUB_PR_GATE.md` | Native GitHub PR Gate / Check Runs with inline diff annotations, `PR-introduced` vs `pre-existing` delta filtering, sticky summary comments, and CLI/Composer/MCP/webhook wiring |
| `POWER_USER_SECURITY_SUITE.md` | Full-tree adaptive scanner (`MAX_FILES = 60`), 6-lockfile paginated OSV.dev CVE audit, TypeScript AST taint SAST, container image scan, runtime/CSPM probe, SARIF 2.1.0 export, GitHub power ops, and real `RavinLabs/Corridor-Audit` benchmark |
| `OPENUI_LANG.md` | Real-time OpenUI Lang streaming dashboard renderer (`28` components), Composer integration & interactive prompts |
| `UNIVERSAL_SCANNERS.md` | 8-category universal scanner engine, file matchers, rule catalog (`K8S-*`, `IAC-*`, `SRV-*`, `PKG-*`, `SEC-*`, `GOV-*`, `CI-*`), and Blast-Radius Graph integration |
| `BROWSER_AND_PREVIEW.md` | GateLoom Secure Browser (Level 1 SSRF-safe header auditor + Level 2 Admin toggle) and Universal Right-Sidebar Preview (Markdown+Mermaid, PDF, Excel, DOCX, PPTX, Images/SVG) |
| `COMPOSER_AND_WORKSPACE.md` | `GitHub ↔ Local` toggle, structured `workspaceContext`, `linkedRepo` guardrail, streaming agent loop & TUI parity |
| `AUTH_AND_SAAS.md` | Dual-mode Offline vs. Cloud GitHub OAuth, 4-table SQLite schema, `gateloom://` deep link & Super Admin API |
| `COMPARISON.md` | Honest comparison vs. `gh`, Zizmor, actionlint, Hadolint, Trivy, StepSecurity & GitHub Autofix |
| `DESKTOP_AND_INSTALLERS.md` | Frameless title bar, OS data/cache/keychain storage, Windows NSIS `PATH` installer & unsigned cross-OS matrix |
| `ENGINEERING.md` | Coding standards: file size, folder tree, typing, errors, tests, commits |
| `IDEA_AND_VISION.md` | Problem, users, why GateLoom, honest scope |
| `ARCHITECTURE.md` | System architecture, rule catalog, API surface (update when code changes) |
| `REQUIREMENTS.md` | Hackathon deliverables + rubric alignment checklist |
| `IMPLEMENTATION_PLAN.md` | Day-by-day schedule and demo script |

Rule: when code behavior changes, update the matching doc in the same commit. Docs must never
claim features the code does not have.
