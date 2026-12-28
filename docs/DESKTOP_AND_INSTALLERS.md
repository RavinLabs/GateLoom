# Desktop App, Storage & Cross-OS Installers

GateLoom's desktop app (`desktop/`) wraps the exact same React UI and Express/Node backend in an isolated Electron shell (`contextIsolation: true`, `nodeIntegration: false`).

---

## 1. Custom Frameless Title Bar

- Electron runs with `frame: false` and renders `web/src/components/TitleBar.tsx` using GateLoom's own dark theme (native minimize, maximize/restore, close via IPC in `desktop/preload.cjs`).
- All sticky panes and sidebars offset cleanly by `var(--titlebar-h, 0px)` (`styles.css`, `rightSidebar.css`, `settings.css`, `composerSidebar.css`) so content never overlaps the window chrome.

## 2. Where Data, Settings, Keys & Cache Live

| Data | Location | Persists? | Permissions |
| :--- | :--- | :---: | :---: |
| **Desktop scan history (`runs.json`)** | Linux: `~/.config/GateLoom/data/` · macOS: `~/Library/Application Support/GateLoom/data/` · Windows: `%APPDATA%\GateLoom\data\` | Yes | `0700` / `0600` |
| **UI settings, cached model list & Composer chats** | `<userData>/Local Storage/` | Yes | OS user profile |
| **Electron / Chromium cache** | `<userData>/Cache/` (clearable in **Settings → Data → Clear app cache**) | Yes | OS user profile |
| **UI LLM API key & GitHub token** | `sessionStorage` (memory-only per window) | **No** (cleared on quit) | Memory only |
| **CLI / TUI settings & API key** | `~/.gateloom/settings.json` (Windows: `%USERPROFILE%\.gateloom\settings.json`) | Yes | `0700` / `0600` |
| **CLI / TUI saved sessions** | `~/.gateloom/tui-sessions/<id>.json` | Yes | `0700` / `0600` |

`server/src/cli/keychain.ts` is wired directly into `server/src/cli/settings.ts` (zero-dependency macOS Keychain / Linux `secret-tool`, no native addons): when available, API keys are stored in the OS keychain and `settings.json` stores `apiKey: ""` + `apiKeyStoredInKeychain: true` (falling back to `0600` JSON otherwise). **Settings → Data** exposes `Open data folder` and `Clear app cache` via Electron IPC.

## 3. Windows NSIS Installer (`desktop/scripts/installer.nsh`)

Configured in `desktop/package.json`:
- **Interactive setup:** `oneClick: false`, `allowToChangeInstallationDirectory: true`, `allowElevation: true` (supports per-user `%LOCALAPPDATA%\Programs\GateLoom\` and all-users `C:\Program Files\GateLoom\`).
- **Auto `PATH` registration:** `desktop/scripts/installer.nsh` adds `$INSTDIR\resources\bin` (`gateloom.cmd`) to User or Machine `PATH` via PowerShell (avoiding NSIS string truncation on long `PATH` values) and removes it cleanly on uninstall.
- **Shortcuts & branding:** Desktop and Start Menu shortcuts (`GateLoom`) plus custom rounded-square NSIS artwork (`desktop/assets/installerSidebar.bmp` 164×314, `installerHeader.bmp` 150×57).
- **Honest OS limits:** Windows 10/11 blocks third-party installers from programmatically force-pinning to the taskbar; users pin from Start Menu or Desktop in one right-click.

## 4. Unsigned Cross-OS Build Matrix (`x64` & `arm64`)

All builds are intentionally **unsigned** (`identity: null`, `hardenedRuntime: false`, `gatekeeperAssess: false`, `signAndEditExecutable: false`) and run via `.github/workflows/desktop-release.yml`:

| OS | Architectures | Formats |
| :--- | :---: | :--- |
| **Linux** | `x64`, `arm64` | `.deb`, `.rpm`, `.AppImage` |
| **Windows** | `x64`, `arm64` | `.exe` (NSIS installer + portable) |
| **macOS** | `x64`, `arm64` | `.dmg`, `.zip` |

> **Hardened release publishing:** The `build` matrix sets `timeout-minutes: 45`, and `publish` uses `if: always() && needs.resolve-tag.result == 'success'` so a single cancelled/failed runner logs a warning without blocking upload of all other completed installers and `SHA256SUMS-desktop.txt`.  
> **Latest observed CI matrix run (`52352129092`):** `Windows (x64)`, `Windows (arm64)`, `Linux (x64)`, `Linux (arm64)`, and `macOS (arm64)` all **succeeded**; `macOS (x64)` was cancelled (prior to the `if: always()` hardening).
