# server/src/llm/

Provider model discovery and authoritative model metadata catalog synchronization.

| File | Responsibility |
|---|---|
| `llmDiscovery.ts` | Live model discovery (`/models`, Ollama `/api/tags`), connection testing, and provider capability probing |
| `modelMetadataCatalog.ts` | Syncs `https://models.dev/api.json` (`330+` providers, `10,900+` models, 6h background refresh), snapshot-suffix normalization (`claude-sonnet-4-20250514` → `claude-sonnet-4`), and persistent runtime-learned context limits (`learned-runtime-limits.json`) with precedence `provider-reported > runtime-learned > catalog > undisclosed` |

Updates are broadcast live over SSE (`llm:metadata`).
