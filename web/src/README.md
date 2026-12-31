# web/src/

| File / folder | Responsibility |
|---|---|
| `main.tsx` | Entry point only: mount `App` |
| `App.tsx` | Shell only: state (health, history, loading, run, view) + layout composition + `React.lazy()` code-splitting |
| `desktop.d.ts` | TypeScript declarations for `window.gateloomDesktop` Electron preload API |
| `api/` | API client, shared wire types, and Composer session API helpers (see `api/README.md`) |
| `hooks/` | Reusable React hooks for SSE events, queues, resizing, and workspace files (see `hooks/README.md`) |
| `lib/` | Pure domain/utility modules: sessions, context stats, export, catalog, settings (see `lib/README.md`) |
| `styles/` | Global stylesheets (`styles.css`, `results.css`) (see `styles/README.md`) |
| `openui/` | Official `@openuidev/react-lang` integration: dark-mode Zod-typed components and `<Renderer />` wrapper |
| `components/` | Feature-grouped UI components, each with its own `README.md` (see `components/README.md`) |

Rules: keep components pure from props where practical; keep API calls inside `api/` or top-level shells; keep shared status→CSS mapping in `components/security/statusClass.ts`.
