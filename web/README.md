# web/

React 18 + Vite + TypeScript dashboard, `@xyflow/react` blast-radius graph, `lucide-react` icons.

## Run
```bash
npm install
npm run build   # production build into dist/ (served by the server)
npm run dev     # dev server on :5173, proxies /api to server :8787
```
The frontend talks to relative `/api/*` paths only — in production the Express server serves
this build and the API on one port/origin. No API keys ever reach the browser.

See `src/README.md` for structure.
