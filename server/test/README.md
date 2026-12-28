# server/test/

Automated tests for the GateLoom server (Node's built-in test runner over compiled `dist/`).
Live in three tiers — run all of them with one command:

```bash
npm test   # tsc && node --test --test-concurrency=1 "dist/test/**/*.test.js"
```

| Folder | What belongs there |
|---|---|
| `unit/` | Single-module behavior: scanner rules per file kind, patch verify loop, providers/config, CLI arg parsing + local collection, composer intent parsing, TUI settings/session/render, model discovery parsing, store persistence |
| `integration/` | Modules wired together: supervisor agent tree, HTTP API (in-process app), composer service intents, MCP stdio protocol + tool calls |
| `e2e/` | Real processes: spawn the built CLI and server binaries and drive them black-box (exit codes, JSON output, diff/audit downloads) |
| `fixtures/` | Shared test inputs (see its README) — never shipped product data |

Conventions:
- No network in unit tests (provider HTTP is stubbed; discovery parsing is tested as pure functions).
- Tests that touch shared on-disk state (run store) isolate themselves (temp dirs / cleanup by scan id).
- New rules, patchers, tools, routes, CLI commands, and MCP tools must add tests in the matching tier before they are called done.
- Fixtures are realistic but fictional configs — detection behavior is proven here, while the product itself only ever scans real user repos/workspaces.
