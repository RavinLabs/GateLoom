# unit/

Single-module tests (no network, no servers except stubbed fetch):
scanner rules + patch loop (`scanner.test`, `scannerRules`), providers/config/effort
(`providers`, `liveProvider`), CLI parsing/collection/apply (`cli`), composer parsing
(`composer`), discovery parsing (`llmDiscovery`), TUI settings/session/render (`tui`),
pipeline session stamping (`session`), store persistence (`store`), workspace registry (`workspaceRegistry`).

Run: `npm test` from `server/` (compiles first, runs every tier).
