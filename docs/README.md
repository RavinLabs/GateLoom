# docs/

| Document | Purpose |
|---|---|
| `UPGRADE_PLAN.md` | Full build plan: agentic backend, LLM providers, frontend shell, milestones M0–M7 |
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
