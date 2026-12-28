'use strict';

const { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, shell, Tray } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');

const DEV_URL = process.env.GATELOOM_DEV_URL || '';
let mainWindow = null;
let serverProc = null;
let serverPort = 8787;
let tray = null;
let isQuitting = false;

// CLI / TUI pass-through: if invoked from a terminal with CLI args (e.g.
// `GateLoom --tui`, `GateLoom tui`, `GateLoom scan .`, `GateLoom --help`),
// run the bundled CLI directly in this terminal without opening a GUI window.
const CLI_COMMANDS = new Set(['tui', '--tui', 'scan', 'doctor', 'history', 'explain', 'mcp', 'help', '--help', '-h', '--version', '-v']);
function getCliArgs() {
  const args = process.argv.slice(app.isPackaged ? 1 : 2);
  if (args.length === 0) return null;
  if (CLI_COMMANDS.has(args[0])) return args;
  return null;
}

function resolveCliEntry() {
  if (app.isPackaged) return path.join(process.resourcesPath, 'server', 'dist', 'src', 'cli', 'index.js');
  return path.resolve(__dirname, '..', 'server', 'dist', 'src', 'cli', 'index.js');
}

const cliArgs = getCliArgs();
if (cliArgs) {
  const cliEntry = resolveCliEntry();
  const dataDir = app.isPackaged
    ? path.join(app.getPath('userData'), 'data')
    : path.resolve(__dirname, '..', 'server', 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const child = spawn(process.execPath, [cliEntry, ...cliArgs], {
    stdio: 'inherit',
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      GATELOOM_ALLOW_LOCAL_PATHS: '1',
      GATELOOM_DATA_DIR: dataDir,
    },
  });
  child.on('exit', (code) => process.exit(code ?? 0));
  child.on('error', (err) => {
    console.error(`GateLoom CLI error: ${err.message}`);
    process.exit(1);
  });
  // Do not continue into GUI startup
} else {

const singleLock = app.requestSingleInstanceLock();
if (!singleLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function getIconPath() {
  const candidates = [
    path.join(__dirname, 'assets', 'icon.png'),
    path.join(process.resourcesPath || '', 'assets', 'icon.png'),
  ];
  return candidates.find((p) => fs.existsSync(p));
}

function resolveBundledPaths() {
  if (app.isPackaged) {
    const res = process.resourcesPath;
    return {
      serverEntry: path.join(res, 'server', 'dist', 'src', 'index.js'),
      serverCwd: path.join(res, 'server'),
      staticDir: path.join(res, 'web', 'dist'),
    };
  }
  const root = path.resolve(__dirname, '..');
  return {
    serverEntry: path.join(root, 'server', 'dist', 'src', 'index.js'),
    serverCwd: path.join(root, 'server'),
    staticDir: path.join(root, 'web', 'dist'),
  };
}

function findFreePort(preferred = 8787) {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once('error', () => {
      const fallback = net.createServer();
      fallback.listen(0, '127.0.0.1', () => {
        const addr = fallback.address();
        fallback.close(() => resolve(typeof addr === 'object' && addr ? addr.port : 8799));
      });
    });
    tester.listen(preferred, '127.0.0.1', () => {
      tester.close(() => resolve(preferred));
    });
  });
}

function waitForHealth(url, timeoutMs = 20_000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const req = http.get(`${url}/api/health`, (res) => {
        res.resume();
        if (res.statusCode === 200) {
          resolve();
          return;
        }
        retry();
      });
      req.on('error', retry);
      req.setTimeout(1500, () => {
        req.destroy();
        retry();
      });
    };
    const retry = () => {
      if (Date.now() - start > timeoutMs) {
        reject(new Error(`GateLoom server did not become ready at ${url}/api/health`));
        return;
      }
      setTimeout(tick, 220);
    };
    tick();
  });
}

async function startEmbeddedServer() {
  if (DEV_URL) return DEV_URL;

  const { serverEntry, serverCwd, staticDir } = resolveBundledPaths();
  if (!fs.existsSync(serverEntry)) {
    throw new Error(`Compiled server not found at ${serverEntry}. Run "cd server && npm run build" first.`);
  }

  serverPort = await findFreePort(8787);
  const dataDir = app.isPackaged
    ? path.join(app.getPath('userData'), 'data')
    : path.join(serverCwd, 'data');
  fs.mkdirSync(dataDir, { recursive: true });

  const env = {
    ...process.env,
    ELECTRON_RUN_AS_NODE: '1',
    PORT: String(serverPort),
    GATELOOM_ALLOW_LOCAL_PATHS: '1',
    GATELOOM_DATA_DIR: dataDir,
    GATELOOM_STATIC_DIR: staticDir,
  };

  serverProc = spawn(process.execPath, [serverEntry], {
    cwd: serverCwd,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  serverProc.stdout?.on('data', (chunk) => process.stdout.write(`[server] ${chunk}`));
  serverProc.stderr?.on('data', (chunk) => process.stderr.write(`[server] ${chunk}`));
  serverProc.on('exit', (code) => {
    serverProc = null;
    if (code && code !== 0) {
      console.error(`GateLoom server exited with code ${code}`);
    }
  });

  const url = `http://127.0.0.1:${serverPort}`;
  await waitForHealth(url);
  return url;
}

function stopEmbeddedServer() {
  if (!serverProc) return;
  try {
    serverProc.kill('SIGTERM');
  } catch {
    // ignore
  }
  serverProc = null;
}

function buildMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' },
              { type: 'separator' },
              { role: 'hide' },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              { role: 'quit' },
            ],
          },
        ]
      : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'Open Local Folder…',
          accelerator: 'CmdOrCtrl+O',
          click: async () => {
            if (!mainWindow) return;
            const res = await dialog.showOpenDialog(mainWindow, {
              title: 'Select Repository Folder',
              properties: ['openDirectory'],
            });
            if (!res.canceled && res.filePaths[0]) {
              mainWindow.webContents.send('gateloom:folder-picked', res.filePaths[0]);
            }
          },
        },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'Install "gateloom" CLI Command…',
          click: () => {
            if (process.platform === 'win32') {
              const winShim = app.isPackaged
                ? path.join(process.resourcesPath, 'bin')
                : path.join(__dirname, 'bin');
              dialog.showMessageBox({
                type: 'info',
                title: 'Install GateLoom CLI',
                message: 'Add this folder to your Windows PATH to run "gateloom" or "gateloom tui" in PowerShell / VS Code terminal:',
                detail: winShim,
              });
              return;
            }
            const shim = app.isPackaged
              ? path.join(process.resourcesPath, 'bin', 'gateloom')
              : path.join(__dirname, 'bin', 'gateloom');
            const destDir = path.join(app.getPath('home'), '.local', 'bin');
            const dest = path.join(destDir, 'gateloom');
            try {
              fs.mkdirSync(destDir, { recursive: true });
              fs.chmodSync(shim, 0o755);
              if (fs.existsSync(dest) || fs.lstatSync(dest, { throwIfNoEntry: false })) fs.unlinkSync(dest);
              fs.symlinkSync(shim, dest);
              dialog.showMessageBox({
                type: 'info',
                title: 'GateLoom CLI Installed',
                message: 'You can now run "gateloom" or "gateloom tui" in VS Code or any terminal.',
                detail: `Linked: ${dest} -> ${shim}\n\nMake sure ~/.local/bin is in your PATH.`,
              });
            } catch (err) {
              dialog.showErrorBox('Could not install CLI command', err instanceof Error ? err.message : String(err));
            }
          },
        },
        { type: 'separator' },
        {
          label: 'GateLoom on GitHub',
          click: () => shell.openExternal('https://github.com/RavinLabs/GateLoom'),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function loadingHtml() {
  return `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html>
<html>
<head><meta charset="utf-8"><title>GateLoom</title>
<style>
  body { margin:0; height:100vh; display:flex; flex-direction:column; align-items:center; justify-content:center;
    background:#090b0f; color:#e5e7eb; font-family:system-ui,-apple-system,sans-serif; gap:14px; }
  .spin { width:28px; height:28px; border-radius:999px; border:2.5px solid #1f2937; border-top-color:#38bdf8;
    animation: s 0.75s linear infinite; }
  @keyframes s { to { transform: rotate(360deg); } }
  small { color:#6b7280; font-size:12px; }
</style></head>
<body>
  <div class="spin"></div>
  <div style="font-size:15px;font-weight:600;letter-spacing:-0.01em">Starting GateLoom…</div>
  <small>Launching local verification engine</small>
</body></html>`)}`;
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 620,
    backgroundColor: '#090b0f',
    title: 'GateLoom',
    frame: false,
    icon: getIconPath(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      if (!url.startsWith(`http://127.0.0.1:${serverPort}`) && !url.startsWith(`http://localhost:${serverPort}`)) {
        shell.openExternal(url);
        return { action: 'deny' };
      }
    }
    return { action: 'allow' };
  });

  await mainWindow.loadURL(loadingHtml());

  try {
    const url = await startEmbeddedServer();
    await mainWindow.loadURL(url);
  } catch (err) {
    dialog.showErrorBox('GateLoom failed to start', err instanceof Error ? err.message : String(err));
    app.quit();
  }

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('gateloom:win-maximized', true);
  });
  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('gateloom:win-maximized', false);
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting && tray) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function createTray() {
  const iconPath = getIconPath();
  if (!iconPath) return;
  try {
    const img = nativeImage.createFromPath(iconPath).resize({ width: 18, height: 18 });
    tray = new Tray(img);
    tray.setToolTip('GateLoom — Running in background');
    tray.setContextMenu(
      Menu.buildFromTemplate([
        {
          label: 'Open GateLoom',
          click: () => {
            if (!mainWindow) {
              void createWindow();
            } else {
              mainWindow.show();
              mainWindow.focus();
            }
          },
        },
        { type: 'separator' },
        {
          label: 'Quit GateLoom Completely',
          click: () => {
            isQuitting = true;
            stopEmbeddedServer();
            app.quit();
          },
        },
      ])
    );
    tray.on('click', () => {
      if (!mainWindow) return;
      if (mainWindow.isVisible()) mainWindow.focus();
      else {
        mainWindow.show();
        mainWindow.focus();
      }
    });
  } catch {
    tray = null;
  }
}

ipcMain.handle('gateloom:win-minimize', () => {
  mainWindow?.minimize();
});

ipcMain.handle('gateloom:win-maximize', () => {
  if (!mainWindow) return false;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
  return mainWindow.isMaximized();
});

ipcMain.handle('gateloom:win-close', () => {
  mainWindow?.close();
});

ipcMain.handle('gateloom:win-is-maximized', () => {
  return Boolean(mainWindow?.isMaximized());
});

ipcMain.handle('gateloom:open-data-dir', async () => {
  const dataDir = app.isPackaged
    ? path.join(app.getPath('userData'), 'data')
    : path.resolve(__dirname, '..', 'server', 'data');
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  await shell.openPath(dataDir);
  return dataDir;
});

ipcMain.handle('gateloom:clear-cache', async () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    await mainWindow.webContents.session.clearCache();
  }
  return true;
});

ipcMain.handle('gateloom:pick-folder', async () => {
  if (!mainWindow) return null;
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Local Repository Folder',
    properties: ['openDirectory'],
  });
  if (res.canceled || !res.filePaths[0]) return null;
  return res.filePaths[0];
});

ipcMain.handle('gateloom:open-external', async (_event, url) => {
  if (typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://'))) {
    await shell.openExternal(url);
  }
});

app.whenReady().then(() => {
  buildMenu();
  createTray();
  void createWindow();

  app.on('activate', () => {
    if (!mainWindow) {
      void createWindow();
    } else {
      mainWindow.show();
      mainWindow.focus();
    }
  });
});

app.on('before-quit', () => {
  isQuitting = true;
  stopEmbeddedServer();
});
app.on('window-all-closed', () => {
  if (isQuitting || !tray) {
    stopEmbeddedServer();
    if (process.platform !== 'darwin') app.quit();
  }
});
}
