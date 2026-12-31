# web/test/

Vitest unit and component tests for the GateLoom web frontend, grouped 1 level deep by feature.

| Folder | Responsibility |
|---|---|
| `composer/` | Composer question card, Steer & Queue, sessions, context stats, message export, and OpenUI Lang output |
| `sidebar/` | Right-sidebar tabs, utils, and Secure Browser tab tests |
| `overview/` | Overview dashboard, welcome screen, formatting utils, blast-radius graph layout, and preview utils |
| `core/` | API client, hooks, Markdown renderer, model catalog, settings, and Admin panel tests |
| `components/` | Cross-cutting component integration test suites (`components`, `components2`, `components3`) |

Run with `npm --prefix web test`. Each subfolder includes its own `README.md`.
