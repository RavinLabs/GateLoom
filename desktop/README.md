# desktop/

Electron shell for GateLoom: a thin native window around the exact same web app
and local GateLoom server — no separate UI implementation.

## How it works
- `main.cjs` — Electron main process: single-instance lock, spawns the bundled
  GateLoom server (`server/dist` + its `node_modules` shipped as resources),
  picks a free port, opens the window at the local server URL, native menus/dialogs.
- `preload.cjs` — minimal secure bridge exposed to the renderer (no Node access leaked).
- `assets/` — packaging icons (`icon.png`, `icon.ico`).

## Run (development)
```bash
npm install
npm run prepare:app   # builds server/ and web/ production bundles
npm start             # electron .
```
Or point `GATELOOM_DEV_URL` at a dev server to skip bundling.

## Package installers
```bash
npm run pack          # unpacked app in dist/
npm run build:linux   # deb + rpm + AppImage (electron-builder)
npm run build:win     # NSIS installer + portable
npm run build:mac     # DMG
npm run build:all     # everything
```
Packaging config (appId, targets, `extraResources` for server/web bundles) lives in
`package.json` under `build`. Keep the web/server builds green before packaging:
`../server && npm test`, `../web && npm run build`.
