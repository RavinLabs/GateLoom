# mcp/

GateLoom MCP (Model Context Protocol) server over stdio JSON-RPC, so AI clients can call
GateLoom tools directly instead of scraping the dashboard.

## Run
```bash
cd server && npm run build && npm run mcp
```
Then point your MCP client at: `node /absolute/path/to/Gateloom/server/dist/src/mcp/server.js`
(with `GITHUB_TOKEN` in env for private repos; never pass tokens as tool arguments if you can avoid it).

## Tools
| Tool | Purpose |
|---|---|
| `gateloom_list_demos` | List built-in demo presets |
| `gateloom_scan_demo` | Scan a demo preset |
| `gateloom_scan_repo` | Fetch configs from a GitHub repo (public or token/private) and scan |
| `gateloom_scan_local` | Scan a local workspace path on this machine |
| `gateloom_list_scans` / `gateloom_get_scan` | Read stored scan history |
| `gateloom_doctor` | Runtime/provider status (no secrets) |

| File | Responsibility |
|---|---|
| `server.ts` | Entry point: stdio transport, JSON-RPC dispatch (initialize/ping/tools/list/tools/call) |
| `tools.ts` | Tool definitions + handlers; reuses the same pipeline/store as web and CLI |
