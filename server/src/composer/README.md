# server/src/composer/

Autonomous agent loop and deterministic command router behind `POST /api/composer`, `POST /api/composer/stream`, `POST /api/composer/permission`, and the terminal TUI.

| File | Responsibility |
|---|---|
| `agentLoop.ts` | Uncapped live SSE streaming tool-calling loop (OpenAI-compatible `/chat/completions` + direct Anthropic `/v1/messages` SSE via `anthropicAdapter.ts`) with unique `agentId` / `parentAgentId` fingerprints (`agent_start`, `reasoning`, `tool_start`, `tool_output`, `tool_done`, `steps`, `subagent_*`, `compaction_*`, `context`, `text`, `usage`). Runs independent tool calls concurrently via `Promise.allSettled` (preserving original `tool_call_id` order via `slotResults[]`) while serializing mutating/interactive calls. Uses `BASE_AGENT_PROMPT` for subagents so they return factual Markdown reports, auto-completes leftover `in_progress` steps, learns exact runtime context limits from HTTP overflow errors (`modelMetadataCatalog.ts`), and stops both consecutive and `A→B→A→B` oscillations (`seenRoundSigs` Map). Handles **`gateloom_spawn_subagents`** (1–6 parallel children). |
| `agentTools.ts` | **54 real tools** (`AGENT_TOOL_SCHEMAS`): **`gateloom_spawn_subagents`** (up to 6 parallel child subagents) + **`gateloom_update_steps`** + **`gateloom_compact_context`** + unified `resolveGitHubToken()` across all GitHub tools + **`gateloom_github_commit_file`** (works on empty repos) + **headless web tools** (`gateloom_web_search`, `gateloom_web_fetch`, `gateloom_web_crawl` — zero base64 in agent mode) + 10 core scan/GitHub Ops tools + **7 Secure Browser tools** + supply-chain/SAST/image/runtime tools + 5 scoped local workspace/git tools (`resolveScopedLocalPath()`) + `gateloom_ask_user` |
| `toolOutput.ts` | OpenCode + DeepSeek Harness parity tool-output truncator & disk spill store (`2,000 lines`, `50 KiB`, `24,000 chars` head+tail, 7-day TTL, honest `saved`/`unavailable` status) |
| `anthropicAdapter.ts` | Direct Anthropic `/v1/messages` payload builder, response parser, and live SSE stream reader (`thinking_delta`, `text_delta`, `input_json_delta`, usage) |
| `fileDiff.ts` | Computes bounded unified diff hunks (`@@ -a,b +c,d @@`) and line `+additions / -deletions` counts for `workspace_write_file` and Composer's `[Review]` drawer |
| `openUiPrompt.ts` | Streaming OpenUI Lang system prompt instructions for 28 Zod-typed UI components |
| `permissions.ts` | Session-scoped interactive permission prompts (`allow` / `always` / `deny`, 60s safe-deny timeout) for mutating tools (`Ask` / `Auto approve` / `Full access`) |
| `userQuestions.ts` | Interactive multi-choice user clarification cards (`gateloom_ask_user`), auto-picks recommended option in `full` mode |
| `compact.ts` | OpenCode-style context compaction engine: 75–98% auto-threshold, per-model context-window detection, in-loop compaction, progressive transcript shrinking, `<conversation-checkpoint>` + `<subagents>` metadata, overflow retry (`[0.85, 0.7, 0.5, 0.35]`), direct Anthropic & OpenAI Responses compact adapters, and `clipToolOutputString` |
| `reasoningParams.ts` | Maps selected model effort to OpenAI, OpenRouter, Anthropic Messages, and NVIDIA Nano Omni request fields |
| `parse.ts` | Deterministic natural-language intent parser + optional LLM classification fallback |
| `service.ts` | Deterministic intent executor + clean greeting/no-LLM fallback when no API key is configured |

Rules:
- When `llm.mode === 'live_llm'`, Composer routes prompts directly to `runComposerAgentLoop` with zero canned template overrides.
- The model decides how long to run, how many steps to take, and when it is finished; only the user's Stop button (`AbortSignal`), a genuine network/HTTP error, or 3 identical tool-call rounds (including `A→B→A→B` oscillations via `seenRoundSigs`) stop it early.
- Every main agent turn and child subagent gets a unique `agentId` / `parentAgentId` persisted in SQLite `composer_sessions` and displayed live in `BottomDock` → `Trajectory` and `Trace`.
- Local workspace tools strictly require `GATELOOM_ALLOW_LOCAL_PATHS=1` and always block `.env`, private keys, and credential files.
