# routes/

Integration route registrars mounted from `../app.ts`:

- `integrations.ts` — `gh` status/login-start/repos, LLM discovery/test routes, and remote MCP `ALL /mcp`.
- `workspace.ts` — Opt-in local workspace routes (`GATELOOM_ALLOW_LOCAL_PATHS=1`, `defaultRoot: undefined` so no folder is auto-assigned) plus `GET /api/workspace/git-remote` returning `githubSlug`, `branch`, `dirty` (`git status --porcelain`), `ghLogin`, and `accountMatches`.
