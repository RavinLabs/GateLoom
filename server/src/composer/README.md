# composer/

Natural-language operation layer for GateLoom: a message in, a real GateLoom action out.

| File | Responsibility |
|---|---|
| `parse.ts` | Intent parsing: deterministic rules extract URL/path/scan-id/query first; optional LLM classification only when a live provider is configured, with deterministic entities always winning |
| `service.ts` | Intent execution: scan repo/local, history, show, explain, export, doctor — returns reply text + the resulting scan when one ran |

Intents: `scan_repo`, `scan_local`, `history`, `show_scan`, `explain`, `export`, `doctor`, `status`, `help`.
Local-path scans respect the same server opt-in guard as the REST API (`GATELOOM_ALLOW_LOCAL_PATHS=1`);
the CLI and MCP server scan local disks directly. Exposed at `POST /api/composer` and used by the web Composer view.
