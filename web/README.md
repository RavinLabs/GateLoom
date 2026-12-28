# web/

React 18 + Vite + TypeScript dashboard, `@xyflow/react` blast-radius graph, `lucide-react` icons.

## Run
```bash
npm install
npm test        # runs Vitest unit & component suites
npm run build   # production build into dist/ (served by the server)
npm run dev     # dev server on :5173, proxies /api to server :8787
```
Key UI additions:
- **Composer (`ComposerDock.tsx`, `ComposerPanel.tsx`):** animated `GitHub ↔ Local` mode toggle, structured `workspaceContext` payloads, `dirty`/`clean` & `gh` account mismatch tooltip/warning, interleaved `parts[]` timeline, and live streaming `MarkdownText.tsx`.
- **Desktop Chrome & Tooltips:** custom frameless `TitleBar.tsx` (offsets sticky panes via `--titlebar-h`) and global rounded-square `GlobalTooltip.tsx`.
- **Model Sync & Search:** `localStorage`-cached model discovery synced between Settings and Composer `ModelPicker`, with a rounded-square search box in `ModelsPreview.tsx`.

The frontend talks to relative `/api/*` paths only — in production the Express server serves
this build and the API on one port/origin. No API keys ever reach the browser.

See `src/README.md` for structure.
