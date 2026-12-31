# server/src/core/

Core runtime infrastructure shared across routes, CLI, MCP, and Composer.

| File | Responsibility |
|---|---|
| `pipeline.ts` | End-to-end deterministic scan pipeline orchestration: scan → correlate → patch/verify → advise → audit |
| `store.ts` | Multi-tenant persistent scan store (`node:sqlite`, `gateloom.db`, WAL mode, `tenant_id` isolation, `summary_json`-only list reads, `enc:v2:` encryption) |
| `composerSessionsDb.ts` | Multi-tenant SQLite (`composer_sessions`) encrypted chat session store sharing `gateloom.db` |
| `audit.ts` | Tamper-evident SHA-256 hash-chained audit trail builder and verifier |
| `events.ts` | Tenant-scoped real-time SSE broadcast bus (`GET /api/events`), including scan, workspace, session, and `llm:metadata` events |
| `middleware.ts` | Request ID (`X-Request-Id`), security headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`, `HSTS`), structured JSON logging, Origin CSRF guard, and tiered per-IP rate limiting |
| `workspaceRegistry.ts` | Canonicalized local workspace registry (never deletes files on disk when removing a workspace) |
| `fileMime.ts` | Shared MIME type, binary detection, and preview byte caps (`500 KB` text, `8 MB` binary) |
| `demos.ts` | Internal test-fixture configuration sets used exclusively by automated tests |
