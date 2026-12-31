# server/src/cli/commands/

Shared CLI command implementations, server HTTP client, local settings, session persistence, and self-updater.

| File | Responsibility |
|---|---|
| `args.ts` | Argument parser for CLI flags, positional targets, and bare `--tui` / `tui` launch |
| `apply.ts` | Safe verified-diff patch application helper |
| `client.ts` | HTTP client talking to a local or remote GateLoom server |
| `collect.ts` | Local workspace configuration file collector respecting ignore and secret-file rules |
| `providers.ts` | Builds runtime `ProviderConfig` from CLI settings (slot routing + reasoning effort gating) |
| `render.ts` | Clean terminal output formatters for scans, findings, tables, and JSON |
| `sessionStore.ts` | Persistent TUI/CLI session store (save, list newest-first, reload, path-traversal guard, delete) |
| `settings.ts` | CLI settings JSON round-trip in the user config home with safe env defaults |
| `update.ts` | In-terminal updater (`/update` & `gateloom update`): GitHub release lookup, SHA-256 verification against `SHA256SUMS-desktop.txt`, temp-cache reuse, live progress bar, and native OS elevation |
