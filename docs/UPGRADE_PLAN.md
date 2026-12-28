# GateLoom — Full Build Plan (Real Frontend + Agentic Backend + LLM Providers)

> Working method: **read reference code to learn patterns, write all code fresh in this repo.**
> Nothing is copy-pasted from OpenCode (`opencode/`) or DeepSeek Harness (`deepseek-harness/`);
> their ideas are studied and re-implemented at GateLoom scale. Libraries are used via npm and
> disclosed in README. Deterministic code is the source of truth; the LLM advises/proposes,
> never decides validity. **Every milestone: build → test → commit to `main` → push.**

## 1. Reference patterns to study (read-only, then re-implement)

From `deepseek-harness/` (checked out locally) and OpenCode (once cloned):
- **Tool registry:** capabilities register into a typed registry; the agent loop calls tools, never
  hardcodes steps. → GateLoom: `tools/` registry for scanner/correlator/patcher/verifier tools.
- **Typed events / run log:** every model-visible input is reconstructable from a session log.
  → GateLoom: audit trail is already that log; extend to typed trace events per agent step.
- **Explicit config resolution:** validated config fields resolved in one place, no hidden defaults
  buried in run logic, no hardcoded tunables. → GateLoom: single `resolveProviderConfig()` from env.
- **Structured typed errors:** failures are typed and actionable, never silent catches.
  → GateLoom: typed `ScanError` codes surfaced in UI.
- **Provider abstraction:** interchangeable model providers behind one interface.
  → GateLoom: OpenAI-compatible provider layer (§3).

Note: `opencode/` currently contains only an empty `.git` (no checkout) — clone it properly
(`git clone https://github.com/anomalyco/opencode`) when study of that codebase is needed.

## 2. Target product (end state)

Single deployed service (React dashboard + Node/Express API):

- **Frontend (React + Vite + React Flow):** app shell, sidebar views — Overview, Findings,
  Blast-Radius Graph, Verified Diff, Audit Trail, Scan History. Findings filters/search, detail
  drawer, graph↔finding linking, before/after summary, loading/empty/error states, responsive.
- **Backend agent runtime:** Ingest → Scanner tools → Cross-File Correlator → Context Rules →
  Patch Proposer (deterministic patchers + optional LLM) → Verifier (**real bounded retry loop**)
  → Advisor/Report (LLM, advisory only) → Audit chain + Diff/SARIF export.
- **Memory:** persistent run history (JSON store; SQLite only if time), per-run audit trail.

## 3. LLM provider integration

- `providers.ts`: one provider interface (`chat(messages, opts)`) over an OpenAI-compatible
  endpoint configured by `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL`. Usable with OpenAI,
  Azure OpenAI, OpenRouter, Groq, Together, local Ollama-style endpoints, etc.
  **[Unverified]** each provider's current endpoint/pricing — user verifies; GateLoom is tested
  on the OpenAI-compatible shape plus deterministic fallback.
- Optional task routing: `LLM_MODEL_FAST` (advisor) / `LLM_MODEL_STRONG` (patch reasoning),
  falling back to `LLM_MODEL`, then deterministic explanations.
- Guardrails: timeouts, response validation, per-scan call budget, keys server-side only,
  any LLM failure degrades to deterministic mode — scans never fail because the LLM failed.
- `/api/health` reports mode + model name (never keys).

## 4. Features

### P0 — ship for hackathon
Frontend shell + 6 views; history panel (existing APIs); findings filters/search/detail drawer;
graph↔finding linking; before/after strip; polish states. Backend: provider layer; real
2-attempt verify loop with error feedback → then `manual_review`; typed errors; basic rate limit
on `POST /api/scans`; tests (provider fallback, retry recovery + exhaustion, history API, rules).
Docs/deploy: TypeScript-true README, live single-service deployment verified, video from live URL.

### P1 — if time
SSE live trace; SARIF export; per-repo suppression memory; rule toggles per scan; multi-file upload.

### P2 — post-hackathon (roadmap, not faked)
Tauri 2.0 desktop companion (same React UI); GitHub App auto-PR; scheduled re-scans.
Deliberately excluded: login/accounts (fake auth hurts trust).

## 5. Milestones (commit + push to `main` after each, only when green)

- **M0 Baseline:** git init in `Gateloom/`, remote `RavinLabs/GateLoom`, commit current app + this plan. Gate: `npm test` 5/5. ✅ done locally (commit e72d094); push pending credentials (see below).
- **M1 Provider layer:** `providers.ts`, routing envs, health surfacing, fallback tests.
- **M2 Real retry loop:** attempt-2 with verifier error feedback; trace per attempt; UI/README wording matches code.
- **M3 Frontend shell:** sidebar + views + history panel.
- **M4 Findings workspace:** filters/search/drawer + graph linking + before/after strip.
- **M5 Hardening:** rate limit, edge cases, docs consistency, full tests.
- **M6 Deploy:** live single-service URL verified incognito (UI, health, demo scan, diff/audit downloads).
- **M7 Submit:** video from live URL, Devpost with rubric evidence map, submit morning of Dec 31 (deadline 8:45pm IST).

## 6. Risks

Time is the main risk — P1/P2 never block M6/M7. LLM variance handled by deterministic default.
GitHub API rate limits: demo presets are the dependable judge path; failures must be clean errors.
