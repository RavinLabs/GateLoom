# web/src/api/

HTTP API clients and shared TypeScript wire contracts for the GateLoom web app.

| File | Responsibility |
|---|---|
| `api.ts` | REST client helpers (`fetch` wrappers targeting relative `/api/*` endpoints) |
| `apiTypes.ts` | Shared wire types (findings, chains, graph, scan runs, GitHub, workspace, context snapshots) |
| `composerSessionsApi.ts` | Server-backed encrypted Composer session CRUD helpers |
