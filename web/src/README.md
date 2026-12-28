# web/src/

| File / folder | Responsibility |
|---|---|
| `main.tsx` | Entry point only: mount `App` |
| `App.tsx` | Shell only: state (health, history, loading, run, view) + layout composition |
| `api.ts` | API client + response types (`fetch` to relative `/api/*`) |
| `settings.ts` | Persisted UI settings, provider presets, API-key storage (session only), per-scan LLM override builder |
| `styles.css` | Global styles (single file, kept under the 250-line standard) |
| `components/` | One component per file (see its README) |

Rules: components are dumb/pure from props; all fetching lives in `App.tsx`/`api.ts`;
status→CSS mapping lives in `components/statusClass.ts`, not inline in JSX.
