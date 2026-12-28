# cli/

GateLoom terminal application (`gateloom`): one Node codebase for Windows (cmd/PowerShell/
Windows Terminal) and Linux (bash) — no shell-specific scripts anywhere.

## Commands
```
gateloom scan <path|https://github.com/o/r|demo:<id>> [--server <url>] [--json] [--tui]
gateloom demos [--json]
gateloom history [--limit <n>] [--server <url>] [--json]
gateloom show <scan-id> [--server <url>] [--json]
gateloom export <diff|audit> <scan-id> -o <file> [--server <url>]
gateloom doctor [--json]
gateloom serve [--port <n>]
```
Local mode (default) runs the full pipeline in-process and persists runs via the shared
store. `--server` (or `GATELOOM_URL`) connects to a running GateLoom server instead.
Exit codes: `0` ok · `1` high/critical open findings or runtime error · `2` usage error.
`--json` makes every command scriptable by other tools/agents. Honors `NO_COLOR`.

Run from source: `npm run gate -- <args>` in `server/`, or `npm link` for the `gateloom` bin
(npm generates the Windows `.cmd` shim automatically).

| File | Responsibility |
|---|---|
| `index.ts` | Entry point + command dispatch (shebang, exit codes) |
| `args.ts` | Argument parsing, usage text, server URL resolution |
| `collect.ts` | Local directory/file discovery with the same caps as the GitHub fetcher |
| `client.ts` | HTTP client for server mode (health/scan/history/show/downloads) |
| `render.ts` | Terminal rendering: summary table, severity colors (TTY-only), exit-code helper |
| `tui.ts` | Interactive full-screen TUI: arrow/j/k navigation, enter = detail, q quits |

External-process use is via `child_process.spawnSync` without a shell (see `doctor` → `git --version`),
which behaves identically on Windows and Linux.
