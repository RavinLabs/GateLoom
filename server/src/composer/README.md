# server/src/composer/

Autonomous agent loop and deterministic command router behind `POST /api/composer`, `POST /api/composer/stream`, `POST /api/composer/permission`, and the terminal TUI.

| File | Responsibility |
|---|---|
| `agentLoop.ts` | Live SSE streaming OpenAI-compatible tool-calling loop (`reasoning`, `tool_start`, `tool_output`, `tool_done`, `text`, `usage`, `compacted`, invalid-JSON retry, `AbortSignal`, private `workspaceContext` system-prompt injection) |
| `agentTools.ts` | **25 real tools**: 10 core scan/GitHub Ops tools + **3 GitHub App tools** (`gateloom_github_list_repos`, `gateloom_github_read_file`, `gateloom_github_create_pr`) + **7 Secure Browser tools** (`gateloom_browser_status`, `gateloom_browser_scan_url`, `gateloom_browser_open`, `gateloom_browser_screenshot`, `gateloom_browser_inspect_dom`, `gateloom_browser_extract_text`, `gateloom_browser_interact`) + 5 gated local workspace/git tools |
| `permissions.ts` | Session-scoped interactive permission prompts (`allow` / `always` / `deny`, 60s safe-deny timeout) for mutating tools |
| `compact.ts` | Deterministic context-window auto-compaction summarizing older turns when history exceeds budget |
| `parse.ts` | Deterministic natural-language intent parser + optional LLM classification fallback |
| `service.ts` | Deterministic intent executor + clean greeting/no-LLM fallback when no API key is configured |

Rules:
- When `llm.mode === 'live_llm'`, Composer routes prompts directly to `runComposerAgentLoop` with zero canned template overrides.
- Local workspace tools strictly require `GATELOOM_ALLOW_LOCAL_PATHS=1` and always block `.env`, private keys, and credential files.
