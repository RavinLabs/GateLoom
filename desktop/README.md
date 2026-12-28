# desktop/

Electron shell for GateLoom: a thin native window around the exact same web app
and embedded local GateLoom server — no separate UI implementation.

## Architecture
- `main.cjs` — Electron main process:
  - Single-instance lock, dark loading splash screen, GateLoom icon, native menus (`File → Open Local Folder…`, `Help → Install "gateloom" CLI Command…`).
  - **Custom frameless title bar:** runs with `frame: false` and IPC window controls powering `web/src/components/TitleBar.tsx`. See [`docs/DESKTOP_AND_INSTALLERS.md`](../docs/DESKTOP_AND_INSTALLERS.md) for OS storage paths, permissions, and Windows NSIS details.
  - **Embedded server:** spawns bundled `server/dist/src/index.js` (`ELECTRON_RUN_AS_NODE=1`) on a free `127.0.0.1` port with `GATELOOM_ALLOW_LOCAL_PATHS=1`, `GATELOOM_STATIC_DIR`, and `GATELOOM_DATA_DIR` (`server/data` when unpacked; OS `userData/data` when packaged).
  - **System Tray background mode:** closing the window hides GateLoom to the tray so SSE streams, MCP `/mcp`, and background work keep running; `Quit GateLoom Completely` shuts down cleanly.
  - **CLI/TUI pass-through:** launching with `tui`, `--tui`, `scan`, `doctor`, `history`, `explain`, `mcp`, `help`, `--help`, `-h`, `--version`, or `-v` runs `server/dist/src/cli/index.js` directly in the caller's terminal without opening a GUI window.
- `preload.cjs` — Minimal secure `contextBridge` exposing `window.gateloomDesktop` (`pickFolder`, `openExternal`, `openDataDir`, `clearCache`, `onFolderPicked`).
- `scripts/installer.nsh` — Custom Windows NSIS hooks to safely register/remove `$INSTDIR\resources\bin` on User/Machine `PATH` via PowerShell (never truncates long `PATH` values).
- `test/desktop.test.mjs` — Automated smoke tests verifying `package.json` build/NSIS config, assets/BMPs, `installer.nsh`, IPC channels, and Electron isolation (`npm test`).
- `bin/gateloom` & `bin/gateloom.cmd` — Cross-OS terminal launchers (symlink-safe, work both packaged and unpacked, share `server/data` when unpacked).
- `scripts/after-install.sh` & `scripts/after-remove.sh` — `.deb` / `.rpm` hooks to symlink and remove `/usr/local/bin/gateloom`.
- `assets/` — Packaging icons (`icon.png` 512×512, `icon.ico` multi-size) and custom Windows NSIS BMPs (`installerSidebar.bmp` 164×314, `installerHeader.bmp` 150×57) generated from `../assets/logo.svg`.

## Run (Production Unpacked)
```bash
npm install
npm run prepare:app   # builds server/ and web/ production bundles
npm start             # unsets ELECTRON_RUN_AS_NODE automatically & launches Electron
```
Or point `GATELOOM_DEV_URL` at a dev server to skip bundling.

## Package Unsigned Installers (`x64` & `arm64`)
All targets are configured **unsigned** (`identity: null`, `hardenedRuntime: false`, `gatekeeperAssess: false`, `signAndEditExecutable: false`):
```bash
npm run pack          # unpacked directory smoke test
npm run build:linux   # .deb + .rpm (Fedora) + .AppImage (x64 & arm64)
npm run build:win     # .exe NSIS installer + portable (x64 & arm64)
npm run build:mac     # .dmg + .zip (x64 & arm64)
npm run build:all     # everything
```
> **Fedora 45 note:** `electron-builder`'s bundled `fpm` helper needs `libcrypt.so.1` for local `.deb`/`.rpm` packaging (`sudo dnf install libxcrypt-compat`). `.AppImage` builds locally without it. All 6 native OS/arch targets are built automatically in [`.github/workflows/desktop-release.yml`](../.github/workflows/desktop-release.yml).
