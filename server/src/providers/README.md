# providers/

Pluggable LLM layer. One provider interface, OpenAI-compatible transport, deterministic fallback.

| File | Responsibility |
|---|---|
| `provider.ts` | `LlmProvider` interface, OpenAI-compatible client (timeout + shape validation, failures → `null`), deterministic provider, `resolveProvider()` by mode/task |
| `advisor.ts` | Advisory-only chain enrichment; returns an `LlmCallRecord` (provider, model, prompt SHA-256, response size) for the audit log |
| `index.ts` | Barrel exports |

Config is resolved in `../config.ts` (`resolveProviderConfig`): `LLM_BASE_URL`, `LLM_API_KEY`,
`LLM_MODEL`, optional `LLM_MODEL_FAST` / `LLM_MODEL_STRONG` routing, `LLM_TIMEOUT_MS`,
`LLM_MAX_CALLS_PER_SCAN`, and optional `LLM_CONTEXT_WINDOW_TOKENS` for server-hosted custom deployments. Browser-selected models can set a per-model context override in AI Provider settings. Keys never leave the server. No key configured = deterministic mode,
which is the default demo path.
