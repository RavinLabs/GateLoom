# integration/

Wiring tests: modules cooperating across boundaries, still in-process.
- `agents.test` — supervisor spawns the per-file subagent tree; failure isolation.
- `http.test` — real HTTP against the Express app on an ephemeral port (health, scan, composer, llm errors, diff download, delete cleanup).
- `composerService.test` — NL intents executed end-to-end against a temp workspace (scan_local → CF-001 → explain/history/show/export).
- `mcp.test` / `mcpProtocol.test` / `mcpTools.test` — MCP stdio conversation, protocol handler units, and direct tool calls with session stamping.

Run: `npm test` from `server/`.
