# Multi-Agent Composer & Nested Parallel Subagents (`v0.88.1`)

GateLoom Composer runs an **uncapped, autonomous multi-agent loop** with **OpenCode-style in-loop compaction** shared identically across the **Web app (`/app/composer`)**, **Electron desktop**, and **interactive terminal TUI**.

---

## Architecture

```text
Main Composer Agent (agent-main-<id>, depth=0, 54 tools, tool_choice: auto)
  │
  ├─ Simple task  ──► Executes directly (parallel independent tools via Promise.allSettled)
  │
  └─ Complex task (or mid-task escalation on any round)
       └─ Calls gateloom_spawn_subagents([ { role, task }, ... ])   (1–6 parallel, grouped in UI)
            │
            ├── Child :sub-1 (depth=1, 53 tools, parallel tools, pure Markdown report)
            ├── Child :sub-2 (depth=1, 53 tools, parallel tools, pure Markdown report)
            └── Child :sub-N (depth=1, 53 tools, parallel tools, pure Markdown report)
            │
            ▼ (Promise.allSettled — partial failures isolated, slotResults[] preserves API order)
       Factual Markdown reports + rolled-up token usage returned to Main Agent
            │
            ▼
  Unified OpenUI Lang dashboard (28 components, flexible children/tone schema)
  + Unified diffs & "N files changed +X -Y [Review]" drawer (workspace_write_file)
  + Rich terminal block (cwd $ + syntax highlight + exit N pill)
  + Docked fixed-height "Agents working…" bar (zero layout jump)
  + Encrypted SQLite persistence (composer_sessions, enc:v2 AES-256-GCM)
  + Live Trajectory & Trace tree (agentId / parentAgentId)
```

---

## Key Guardrails & Design Decisions

| Feature | Behavior |
| :--- | :--- |
| **LLM-Decided Delegation** | `tool_choice: 'auto'` keeps `gateloom_spawn_subagents` available on every round of `depth === 0`. The model works alone on simple tasks and delegates 1–6 specialists mid-task whenever needed. |
| **Nested Parallel Execution** | Both the **main agent** AND **every subagent** run independent tool calls concurrently via `Promise.allSettled`. Mutating/interactive tools (`workspace_write_file`, `gateloom_update_steps`, `gateloom_ask_user`, permission-gated calls) stay serialized safely. |
| **Exact Message Ordering** | `slotResults[]` appends tool call records and OpenAI-compatible `role: 'tool'` messages in the original `tool_call_id` order even when parallel calls finish out of order. |
| **Full Tool Access** | Every child subagent receives all **53 worker tools** (only `gateloom_spawn_subagents` is omitted at `depth >= 1`). |
| **Pure Factual Subagent Reports** | Subagents use `BASE_AGENT_PROMPT` (without OpenUI Lang instructions) so they return concise, factual Markdown grounded in actual tool outputs — rendered inside a collapsed, formatted **`Report to main agent`** tile. |
| **Nested Collapsible UI Tree** | Consecutive subagents group under one collapsible **`gateloom_spawn_subagents`** tile showing total wall-clock time until the last child completes, while each child keeps its own timestamp and true interleaved **`Thinking → Tool → Thinking → Tool`** timeline (`subagent.parts`). |
| **Live Checklist, Diffs & Terminal** | `gateloom_update_steps` drives an LLM-generated task checklist card (auto-completing leftover `in_progress` steps on finish). `workspace_write_file` computes minimal unified diffs (`+N -M`) with an inline **`[Review]`** drawer. `workspace_run_command` renders a rich terminal header (`cwd $`, syntax highlight, `exit N` pill). |
| **Accessibility & Zero Jitter** | Collapsible regions use HTML `inert` (no `aria-hidden` focus warnings), and **`Agents working…`** is pinned in a fixed `24px` docked slot above the Composer input. |
| **Smart Loop Guard** | Tracks canonical `tool:args` signatures in a `seenRoundSigs` Map; stops cleanly if any signature repeats **3 times** (catches both consecutive and `A→B→A→B` oscillations) and reports completed tool calls instead of spinning forever. |
| **Honest Model Metadata & Runtime Learning** | `server/src/modelMetadataCatalog.ts` syncs `https://models.dev/api.json` (330+ providers, 10,900+ models, 6h cache) and learns exact serving limits from HTTP overflow errors with strict precedence: `provider-reported` > `runtime-learned` > `catalog` > `undisclosed`. |
| **Failure Isolation & Abort** | `Promise.allSettled` isolates a failing child so sibling subagents still finish and report back. Aborting `deps.signal` cancels the entire swarm cleanly. |
| **Unique Trace Fingerprints** | Main turn emits `agent-main-<rand>` (`agent_start`); children emit `${agentId}:sub-${idx + 1}` (`parentAgentId: agentId`). Persisted inside SQLite `composer_sessions` and rendered live in `BottomDock` → `Trajectory` & `Trace`. |

---

## Verified End-to-End Evidence (`2026-12-30` · `v0.82.0`)

### Automated Test Suites
| Suite | Command | Result |
| :--- | :--- | :--- |
| **Server Unit, Integration & E2E** | `cd server && npm test` | **`251 / 251` passed** (`0` failed, `83.9s`, `--test-concurrency=1`) |
| **Server Production Audit** | `cd server && npm audit --omit=dev` | **`0 vulnerabilities`** |
| **Web Unit & Component** | `cd web && npm test` | **`91 / 91` passed** (`21 / 21` files, `3.16s`) |
| **Desktop Packaging & IPC** | `cd desktop && npm test` | **`4 / 4` passed** (`73ms`) |
| **Marketing Site** | `cd site && npm test` | **`4 / 4` passed** (`362ms`) |

### Live Nested-Parallel Smoke Test (`nvidia/nemotron-3.5-super-vl-120b-a12b`)
Prompted the real compiled `runComposerAgentLoop()` on production with 3 simultaneous subagents each firing 2 parallel tools in the same turn:

- **Main ID:** `agent-main-i34kjz` (`depth=0`)
- **All 3 children launched simultaneously within `5ms` (`+13035ms`..`+13040ms`):**
  - `agent-main-i34kjz:sub-1` (`System Doctor`) — `2` parallel tools (`gateloom_doctor` + `gateloom_list_scans`, `1ms` each), `19.6s`, `ok=true`
  - `agent-main-i34kjz:sub-2` (`Package Scout`) — `2` parallel `gateloom_inspect_tarball` (`chalk@5.3.0` `97ms` + `zod@3.24.2` `301ms`), `20.5s`, `ok=true`
  - `agent-main-i34kjz:sub-3` (`Runtime Prober`) — `2` parallel `gateloom_browser_scan_url` (`example.com` `3.48s` + `owasp.org` `4.03s`), `22.4s`, `ok=true`
- **Concurrency:** `MAX_CONCURRENT_SUBAGENTS=3`, **`MAX_CONCURRENT_SUBAGENT_TOOLS_GLOBAL=4`**, `2` parallel tools inside every subagent
- **Subagent wall time:** **`22.36s`** parallel (vs. `62.43s` sequential — **`2.8×` speedup**)
- **Rolled-up usage:** **`68,303` total tokens** across **`8` steps** · **`2,179`-char** OpenUI Lang dashboard · **zero errors**.
