# cli/

GateLoom terminal application (`gateloom`): one Node codebase for Windows (`cmd` / PowerShell /
Windows Terminal) and Linux/macOS (`bash` / `zsh`) — zero shell-specific scripts required.

## Commands
```
gateloom scan <path|https://github.com/o/r> [--server <url>] [--json] [--tui]
gateloom header-scan <url> [--json]      SSRF-safe HTTP/TLS security header audit (Grade A–F)
gateloom runtime-probe <url> [--json]    Agentless runtime probe (headers + exposed paths)
gateloom image-scan <image> [--json]     Container image OS/layer CVE scan (Trivy or static fallback)
gateloom sast <path|github-url> [--json] TypeScript Compiler AST + taint SAST analysis
gateloom polyglot-sast <path|github-url> [--json]  Multi-language SAST (TS/JS, Python, Go, Java, Rust, C/C++)
gateloom supply-chain <path|github-url> [--json]   Pre-advisory typosquat, install-script & behavior analysis
gateloom inspect-tarball <pkg> [version] [--json]  In-memory npm tarball inspection (zero execution)
gateloom reachability <path|github-url> [--json]  AST dependency reachability for OSV-CVE findings
gateloom pr-gate <repo> <pr#> [--dry-run] [--fail-on <sev>] [--json]  Native GitHub PR Check Run + inline annotations + sticky comment
gateloom rules <path|github-url> [--json]      Evaluate custom .gateloom/rules.yml org policy DSL
gateloom ci-harden <path|github-url> [--json]  CI runner egress/tampering audit & Harden-Runner generator
gateloom [--tui]                         Interactive multi-tab terminal TUI
gateloom history [--limit <n>] [--server <url>] [--json]
gateloom show <scan-id> [--server <url>] [--json]
gateloom export <diff|audit|sarif> <scan-id> -o <file> [--server <url>]
gateloom apply <scan-id> [--path <dir>]  Hash-checked patch apply (keeps backups)
gateloom undo <scan-id> [--path <dir>]   Restore originals from apply backups
gateloom doctor [--json]
gateloom login [--server <url>] [--token <tok>]  Browser GitHub OAuth login (or --token for CI/headless)
gateloom logout                          Clear saved CLI server session token
gateloom serve [--port <n>]
gateloom --version
```
Local mode (default) runs the full pipeline in-process and persists runs via the shared
`RunStore`. `--server` (or `GATELOOM_URL`) connects to a running GateLoom server instead.
Exit codes: `0` ok · `1` high/critical open findings or runtime error · `2` usage error.
`--json` makes every command scriptable by other tools/agents. Honors `NO_COLOR`.

## Files
| File | Responsibility |
| :--- | :--- |
| `index.ts` | Entry point + command dispatch (`--version`, `.env` auto-load, `gh auth token` fallback, SQLite warning silence, exit codes) |
| `args.ts` | Argument parsing, usage text, server URL resolution |
| `collect.ts` | Local config discovery (`collectConfigFiles`) + recursive JS/TS source walker for `sast` (`collectSastSourceFiles`, up to `300` files, skips `node_modules`/`dist`/tests/secrets) |
| `apply.ts` | Hash-guarded patch apply/undo with automatic backups |
| `client.ts` | HTTP client for server mode (health/scan/history/show/downloads) |
| `render.ts` | Non-interactive terminal rendering (summary table, severity colors) |
| `providers.ts` | 31 official OpenAI-compatible LLM provider presets (1:1 with web/desktop) |
| `keychain.ts` | Zero-dependency OS keychain helper (macOS Keychain / Linux `secret-tool`) with no native addons |
| `settings.ts` | `~/.gateloom/settings.json` persistence (`0700`/`0600`), OS keychain storage for API keys (with `0600` JSON fallback), effort routing & reasoning detection (zero hardcoded default model) |
| `sessionStore.ts` | Persistent TUI session storage (`~/.gateloom/tui-session.json`) |
| `tui.ts` | Multi-tab interactive TUI loop, slash commands, `PassThrough` SGR mouse filter |
| `tuiRender.ts` | Centered `GATELOOM` wordmark home screen, seamless dark-slate card composer (78-col max), tab bar, rounded overlays |
| `tuiMenus.ts` | Slash command catalog, `@file` context autocomplete, provider/model/settings menu builders |
| `tuiMouse.ts` | Pure SGR mouse event parser & hit-testers (tab bar, `+`, status bar, prompt meta) |
| `tuiLineKeys.ts` | Pure readline line-editing, cursor movement, bracketed paste, menu-insert & prompt-history helpers (keeps `tui.ts` ≤ 1,000 lines) |
| `silenceSqliteWarning.ts` | Pre-import filter suppressing Node v22's noisy `ExperimentalWarning: SQLite` while preserving all other warnings |
| `tuiSettingsKeys.ts` | Keyboard handler for the `Ctrl+,` Settings overlay |
| `browserLogin.ts` | Loopback `127.0.0.1:0/callback` browser OAuth flow with strict callback validation and one-time handoff code exchange (`POST /api/auth/exchange`) |
| `tuiSecurityCommands.ts` | Handles `/pr-gate`, `/reachability`, `/supply-chain`, `/polyglot-sast`, `/rules`, `/ci-harden`, `/login`, and `/logout` slash commands in the TUI (keeps `tui.ts` ≤ 1,000 lines) |
| `tuiActions.ts` | Connects TUI chat prompts to the shared `executeComposerMessage` engine |

## Interactive TUI Slash Commands
- **Scanning & Results:** `/scan <url|path>`, `/pr-gate <repo> <pr#> [--dry-run]`, `/reachability [target]`, `/supply-chain [target]`, `/polyglot-sast [target]`, `/rules [target]`, `/ci-harden [target]`, `/findings`, `/chains`, `/audit`, `/explain <rule>`, `/export diff`, `/export audit`, `/history`
- **Providers, Models & Settings:** `/provider` (31 providers), `/models` (live `/models` discovery), `/thinking <minimal|low|medium|high|xhigh|max>`, `/settings` (`Ctrl+,`)
- **Sessions & System:** `/sessions` (browse, search, resume, `Ctrl+D` delete saved sessions), `/new` (`Ctrl+N` new tab), `/close` (`Ctrl+W` close tab or click **`×`**), `/clear`, `/connect github`, `/doctor`, `/help`, `/exit`
- **Live Autonomous Agent Streaming:** When a live LLM provider is configured, non-slash prompts stream live tool calls, reasoning, and text deltas right inside the TUI with interactive permission prompts (`y` allow · `a` always · `n` deny).

Zero-arg commands execute on the **first `Enter`**. `@file` autocompletes files from the active scan.

## Mouse & Keyboard Controls
- **Top Tab Bar:** Click any tab (`1: …`, `2: …`) to switch · click **`+`** for a new tab · `Ctrl+N` / `Ctrl+W` / `Alt+1–9`
- **Prompt Card:** Click `tab effort` or `ctrl+p models` · `Tab` cycle effort · `Ctrl+P` live model picker · `F1` shortcuts help
- **Bottom Status Bar:** Click `ctrl+, settings`, `ctrl+o context`, or `ctrl+c quit`
- **Menus & Transcript:** Mouse wheel scrolls menu selection when open, or transcript otherwise · `↑↓` (`j`/`k` in pickers) · `PgUp`/`PgDn` · `Esc`
- **No escape-sequence leak:** `inputStream` passes through a `PassThrough` filter that strips `\x1b[<\d+;\d+;\d+[Mm]` **before** `readline.emitKeypressEvents` parses keys.
