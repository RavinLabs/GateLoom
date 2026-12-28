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
| `gateloom_scan_repo` | Fetch configs from a GitHub repo (public or token/private) and scan |
| `gateloom_scan_local` | Scan a local workspace path on this machine |
| `gateloom_list_scans` / `gateloom_get_scan` | Read stored scan history |
| `gateloom_doctor` | Runtime/provider status (no secrets) |

| File | Responsibility |
|---|---|
| `server.ts` | Entry point: stdio transport, JSON-RPC dispatch (initialize/ping/tools/list/tools/call) |
| `tools.ts` | Tool definitions + handlers; reuses the same pipeline/store as web and CLI |

## Remote MCP (Streamable HTTP)
The same tools are served over HTTP at `POST /mcp` on any running GateLoom server
(stateless JSON-RPC; `GET /mcp` returns transport info). Set `GATELOOM_MCP_TOKEN`
on the server to require `Authorization: Bearer <token>` from remote clients.
Stdio (`server.ts`) and HTTP (`../routes/integrations.ts`) share one handler in `protocol.ts`.

## Native GitHub via `gh` CLI
When the `gh` CLI is installed and authenticated on the server machine, the app uses it natively:
status (`GET /api/github/gh-status`), device-flow login started from the UI
(`POST /api/github/gh-login/start`), repo listing (`GET /api/github/gh-repos`), and scans that
reuse gh's own token server-side (`useGhCli: true` on `POST /api/scans`) — the token never reaches the browser.
