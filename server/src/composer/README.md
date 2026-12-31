# server/src/composer/

Autonomous agent loop and deterministic command router behind `POST /api/composer`, `POST /api/composer/stream`, `POST /api/composer/permission`, and the terminal TUI.

| File | Responsibility |
|---|---|
| `agentLoop.ts` | Uncapped live SSE streaming OpenAI-compatible tool-calling loop with unique `agentId` / `parentAgentId` fingerprints (`agent_start`, `reasoning`, `tool_start`, `tool_output`, `tool_done`, `steps`, `subagent_*`, `text`, `usage`, `compacted`). Runs independent tool calls concurrently via `Promise.allSettled` (preserving original `tool_call_id` order via `slotResults[]`) for **both** main agent and subagents while serializing mutating/interactive calls (`workspace_write_file`, `gateloom_update_steps`, `gateloom_ask_user`, permission-gated calls). Uses `BASE_AGENT_PROMPT` for subagents so they return factual Markdown reports (never raw OpenUI Lang), auto-completes leftover `in_progress` steps on finish, and uses a smart 3× identical-call loop guard. Handles **`gateloom_spawn_subagents`** (1–6 parallel children, `depth >= 1` recursion guard, failure isolation, inherited `AbortSignal`, usage roll-up). |
| `agentTools.ts` | **49 real tools** (`AGENT_TOOL_SCHEMAS`): **`gateloom_spawn_subagents`** (up to 6 parallel child subagents) + **`gateloom_update_steps`** (live checklist card) + 10 core scan/GitHub Ops tools + GitHub App & power-ops tools (`TOOL_ALIASES` for `gateloom_github_list_prs` / `list_actions` / `rerun_action` / `dispatch_workflow`) + **7 Secure Browser tools** + supply-chain/SAST/image/runtime tools + 5 gated local workspace/git tools (`workspace_write_file` returns real unified diffs & `+N -M` counts) + `gateloom_ask_user` |
| `fileDiff.ts` | Computes bounded unified diff hunks (`@@ -a,b +c,d @@`) and line `+additions / -deletions` counts for `workspace_write_file` and Composer's `[Review]` drawer |
| `openUiPrompt.ts` | Streaming OpenUI Lang system prompt instructions for 28 Zod-typed UI components |
| `permissions.ts` | Session-scoped interactive permission prompts (`allow` / `always` / `deny`, 60s safe-deny timeout) for mutating tools (`Ask` / `Auto approve` / `Full access`) |
| `userQuestions.ts` | Interactive multi-choice user clarification cards (`gateloom_ask_user`), auto-picks recommended option in `full` mode |
| `compact.ts` | OpenCode-style context compaction engine: 75–98% auto-threshold, in-loop compaction, progressive transcript shrinking, `<conversation-checkpoint>` + `<subagents>` metadata, overflow retry (`[0.85, 0.7, 0.5, 0.35]`), and `clipToolOutputString` |
| `reasoningParams.ts` | Maps selected model effort to OpenAI, OpenRouter, Anthropic Messages, and NVIDIA Nano Omni request fields |
| `parse.ts` | Deterministic natural-language intent parser + optional LLM classification fallback |
| `service.ts` | Deterministic intent executor + clean greeting/no-LLM fallback when no API key is configured |

Rules:
- When `llm.mode === 'live_llm'`, Composer routes prompts directly to `runComposerAgentLoop` with zero canned template overrides.
- The model decides how long to run, how many steps to take, and when it is finished; only the user's Stop button (`AbortSignal`), a genuine network/HTTP error, or 3 consecutive identical tool-call rounds stop it early.
- Every main agent turn and child subagent gets a unique `agentId` / `parentAgentId` persisted in SQLite `composer_sessions` and displayed live in `BottomDock` → `Trajectory` and `Trace`.
- Local workspace tools strictly require `GATELOOM_ALLOW_LOCAL_PATHS=1` and always block `.env`, private keys, and credential files.
