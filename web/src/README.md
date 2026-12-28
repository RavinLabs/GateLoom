# web/src/

| File / folder | Responsibility |
|---|---|
| `main.tsx` | Entry point only: mount `App` |
| `App.tsx` | Shell only: state (health, history, loading, run, view) + layout composition + `React.lazy()` code-splitting |
| `api.ts` | API client + response types (`fetch` to relative `/api/*`) |
| `settings.ts` | Persisted UI settings, provider presets, API-key storage (session only), per-scan LLM override builder |
| `apiTypes.ts` | Shared API wire types (findings, chains, graph, runs, GitHub, workspace) |
| `modelCatalog.ts` | Per-model capability auto-detection (context, reasoning, tools) + effort clamping — estimates, labelled in UI |
| `composerSessions.ts` | Composer session persistence (localStorage): load/save/normalize/export transcripts |
| `contextStats.ts` | Composer context-usage estimation (tokens by category) for the context ring/panel |
| `rightSidebarUtils.ts` | Right-sidebar helpers: file grouping, finding-line maps, GitHub blob URLs |
| `useWorkspaceFiles.ts` | Hook: local workspace browsing state (status, tree, saved projects, disk preview) |
| `usePanelResize.ts` | Hook: right-panel drag-resize pointer handling |
| `useGitHubConnection.ts` | Hook: GitHub connection state (gh status/login, token, hub PRs/runs/workflows, rerun/dispatch) |
| `styles.css` | Global styles (kept within the ≤ 1,000-line ceiling) |
| `components/` | One component per file (see its README) |

Rules: components are dumb/pure from props; all fetching lives in `App.tsx`/`api.ts`;
status→CSS mapping lives in `components/statusClass.ts`, not inline in JSX.
