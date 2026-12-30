# Multi-Agent Composer & Parallel Subagents (`v0.76.0`)

GateLoom Composer runs an **uncapped, autonomous multi-agent loop** shared identically across the **Web app (`/app/composer`)**, **Electron desktop**, and **interactive terminal TUI**.

---

## Architecture

```text
Main Composer Agent (agent-main-<id>, depth=0, 48 tools, tool_choice: auto)
  │
  ├─ Simple task  ──► Executes directly (single agent, zero overhead)
  │
  └─ Complex task (or mid-task escalation on any round)
       └─ Calls gateloom_spawn_subagents([ { role, task }, ... ])   (1–6 parallel)
            │
            ├── Child :sub-1 (depth=1, 47 tools, isolated state & loop guard)
            ├── Child :sub-2 (depth=1, 47 tools, isolated state & loop guard)
            └── Child :sub-N (depth=1, 47 tools, isolated state & loop guard)
            │
            ▼ (Promise.allSettled — partial failures isolated)
       Reports + rolled-up token usage returned to Main Agent
            │
            ▼
  Unified OpenUI Lang dashboard (28 components)
  + Encrypted SQLite persistence (composer_sessions, enc:v2 AES-256-GCM)
  + Live Trajectory & Trace tree (agentId / parentAgentId)
```

---

## Key Guardrails & Design Decisions

| Feature | Behavior |
| :--- | :--- |
| **LLM-Decided Delegation** | `tool_choice: 'auto'` keeps `gateloom_spawn_subagents` available on every round of `depth === 0`. The model works alone on simple tasks and delegates 2–6 specialists mid-task whenever needed. |
| **Parallel Execution (Max 6)** | `minItems: 1`, `maxItems: 6` enforced in both JSON schema (`agentTools.ts`) and runtime (`.slice(0, 6)` in `agentLoop.ts`). |
| **Full Tool Access** | Every child subagent receives all **47 worker tools** (only `gateloom_spawn_subagents` is omitted at `depth >= 1`). |
| **Uncapped Autonomous Loop** | No arbitrary hard `maxRounds` cap, no hard per-step HTTP timeout, and no tool-output truncation. Only the user's **Stop** button (`AbortSignal`), a genuine network/HTTP error, or the smart loop guard terminates early. |
| **Smart Loop Guard** | Tracks canonical `tool:args` signature per round; stops cleanly after **3 consecutive identical rounds** and reports completed tool calls instead of spinning forever. |
| **Failure Isolation & Abort** | `Promise.allSettled` isolates a failing child so sibling subagents still finish and report back. Aborting `deps.signal` cancels the entire swarm cleanly. |
| **Unique Trace Fingerprints** | Main turn emits `agent-main-<rand>` (`agent_start`); children emit `${agentId}:sub-${idx + 1}` (`parentAgentId: agentId`). Persisted inside SQLite `composer_sessions` and rendered live in `BottomDock` → `Trajectory` & `Trace`. |
| **Compact Animated Thinking** | `ThinkingTile` stays **collapsed by default**, renders a single-line animated live preview inside the header while streaming, and expands to full reasoning on click. |
| **TUI Parity** | `server/src/cli/tui.ts` runs the exact same `runComposerAgentLoop()` and displays live `🤖 spawned`, `↳ tool`, and `✓/✗ done` subagent updates. |

---

## Verified End-to-End Evidence (`2026-12-30` · `v0.76.0`)

### Automated Test Suites
| Suite | Command | Result |
| :--- | :--- | :--- |
| **Server Unit, Integration & E2E** | `cd server && npm test` | **`245 / 245` passed** (`0` failed, `82.7s`, `--test-concurrency=1`) |
| **Web Unit & Component** | `cd web && npm test` | **`90 / 90` passed** (`21 / 21` files, `4.09s`) |
| **Desktop Packaging & IPC** | `cd desktop && npm test` | **`4 / 4` passed** (`77ms`) |
| **Marketing Site** | `cd site && npm test` | **`4 / 4` passed** (`349ms`) |

### Live Parallel-Subagent Smoke Test (`nvidia/nemotron-3.5-super-vl-120b-a12b`)
Prompted the real compiled `runComposerAgentLoop()` with a 3-angle audit over `RavinLabs/GateLoom` (`36` files, `25` findings):

- **Main ID:** `agent-main-7hot3b` (`depth=0`)
- **All 3 children launched simultaneously at `7.3s`:**
  - `agent-main-7hot3b:sub-1` (`CI/CD Auditor`) — `3` tools (`gateloom_list_scans`, `gateloom_get_scan`, `gateloom_explain`), `20.6s`, `ok=true`
  - `agent-main-7hot3b:sub-2` (`Supply-Chain Scout`) — `1` tool (`gateloom_inspect_tarball` on `chalk@5.3.0`), `11.8s`, `ok=true`
  - `agent-main-7hot3b:sub-3` (`Runtime Prober`) — `2` tools (`gateloom_runtime_probe`, `gateloom_browser_scan_url` on `https://owasp.org`), `25.0s`, `ok=true`
- **Wall time:** **`25.0s`** parallel (vs. `57.4s` sequential — **`2.3×` speedup**)
- **Rolled-up usage:** **`95,060` total tokens** (`89,245` prompt · `5,815` completion · `2,251` reasoning) across **`11` steps**
- **Synthesized dashboard:** **`4,129` chars** of rendered OpenUI Lang (`HeroBanner`, 4 KPI cards, 3 sections, Callout, Actions)
- **Total runtime:** **`55.5s`**, zero errors, zero timeouts.
