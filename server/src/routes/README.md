# routes/

Integration route registrars mounted from `../app.ts`. Currently: `integrations.ts` (gh status/login/repos, LLM discovery/test, remote MCP HTTP).
`integrations.ts` mounts: gh status/login-start/repos, LLM discovery/test routes, and remote MCP `ALL /mcp`.
