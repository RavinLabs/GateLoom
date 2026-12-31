# server/src/cli/

`gateloom` terminal CLI and interactive full-screen TUI. Entry points stay at the root so `dist/src/cli/index.js` and package bin paths remain stable.

| File / folder | Responsibility |
|---|---|
| `index.ts` | CLI entry point: parses args, dispatches subcommands (`scan`, `history`, `show`, `export`, `doctor`, `serve`, `login`, `update`), or launches the TUI |
| `silenceSqliteWarning.ts` | Suppresses Node's noisy `ExperimentalWarning: SQLite` banner for clean CLI/TUI output |
| `auth/` | CLI authentication, browser OAuth login loop, and OS keychain integration (see `auth/README.md`) |
| `commands/` | Non-TUI command helpers, API client, settings, session store, diff apply, rendering, and `/update` (see `commands/README.md`) |
| `tui/` | Interactive terminal UI: layout, renderer, mouse/keyboard handlers, menus, actions, and security slash commands (see `tui/README.md`) |
