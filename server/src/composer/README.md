# server/src/composer/

Autonomous agent loop and deterministic command router behind `POST /api/composer`, `POST /api/composer/stream`, `POST /api/composer/permission`, and the terminal TUI.

| File | Responsibility |
|---|---|
| `agentLoop.ts` | Live SSE streaming OpenAI-compatible tool-calling loop (`reasoning`, `tool_start`, `tool_output`, `tool_done`, `text`, `usage`, `compacted`, invalid-JSON retry, `AbortSignal`, private `workspaceContext` system-prompt injection) |
| `agentTools.ts` | 15 real tools (10 GateLoom scan/GitHub tools with `resolveScopedRepo()` `linkedRepo` guardrail + 5 gated local workspace/git tools with secret-file blocklist & live `spawn` stdout streaming) |
| `permissions.ts` | Session-scoped interactive permission prompts (`allow` / `always` / `deny`, 60s safe-deny timeout) for mutating tools |
| `compact.ts` | Deterministic context-window auto-compaction summarizing older turns when history exceeds budget |
| `parse.ts` | Deterministic natural-language intent parser + optional LLM classification fallback |
| `service.ts` | Deterministic intent executor + clean greeting/no-LLM fallback when no API key is configured |

Rules:
- When `llm.mode === 'live_llm'`, Composer routes prompts directly to `runComposerAgentLoop` with zero canned template overrides.
- Local workspace tools strictly require `GATELOOM_ALLOW_LOCAL_PATHS=1` and always block `.env`, private keys, and credential files.
