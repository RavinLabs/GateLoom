# server/src/composer/

Autonomous agent loop and deterministic command router behind `POST /api/composer`, `POST /api/composer/stream`, `POST /api/composer/permission`, and the terminal TUI.

| File | Responsibility |
|---|---|
| `agentLoop.ts` | Uncapped live SSE streaming OpenAI-compatible tool-calling loop (`reasoning`, `tool_start`, `tool_output`, `tool_done`, `text`, `usage`, `compacted`, invalid-JSON retry, user `AbortSignal`, guarded SSE error handling, private `workspaceContext` system-prompt injection). No hard per-step timeout, no tool-output truncation, and no arbitrary `maxRounds` cap — instead uses a smart identical-call loop guard (stops only after 3 consecutive identical `tool:args` rounds). |
| `agentTools.ts` | **47 real tools** (`AGENT_TOOL_SCHEMAS`): 10 core scan/GitHub Ops tools + GitHub App & power-ops tools (`gateloom_github_list_repos`, `gateloom_github_read_file`, `gateloom_github_create_pr`, `gateloom_github_pr_gate`, `gateloom_github_bump_cve_pr`, etc.) + **7 Secure Browser tools** (`gateloom_browser_*`) + supply-chain/SAST/image/runtime tools (`gateloom_inspect_tarball`, `gateloom_reachability_audit`, `gateloom_polyglot_sast`, `gateloom_ast_sast`, `gateloom_scan_image`, `gateloom_runtime_probe`, `gateloom_osv_audit`, `gateloom_custom_rules`, `gateloom_ci_harden`, `gateloom_export_sarif`) + 5 gated local workspace/git tools + `gateloom_ask_user` |
| `openUiPrompt.ts` | Streaming OpenUI Lang system prompt instructions for 28 Zod-typed UI components |
| `permissions.ts` | Session-scoped interactive permission prompts (`allow` / `always` / `deny`, 60s safe-deny timeout) for mutating tools (`Ask` / `Auto approve` / `Full access`) |
| `userQuestions.ts` | Interactive multi-choice user clarification cards (`gateloom_ask_user`), auto-picks recommended option in `full` mode |
| `compact.ts` | Deterministic context-window auto-compaction summarizing older turns when history exceeds budget |
| `parse.ts` | Deterministic natural-language intent parser + optional LLM classification fallback |
| `service.ts` | Deterministic intent executor + clean greeting/no-LLM fallback when no API key is configured |

Rules:
- When `llm.mode === 'live_llm'`, Composer routes prompts directly to `runComposerAgentLoop` with zero canned template overrides.
- The model decides how long to run, how many steps to take, and when it is finished; only the user's Stop button (`AbortSignal`), a genuine network/HTTP error, or 3 consecutive identical tool-call rounds stop it early.
- Local workspace tools strictly require `GATELOOM_ALLOW_LOCAL_PATHS=1` and always block `.env`, private keys, and credential files.
