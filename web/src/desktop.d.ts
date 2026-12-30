/// <reference types="vite/client" />
interface DesktopUpdaterState {
  status: 'idle' | 'checking' | 'available' | 'up-to-date' | 'downloading' | 'ready' | 'installing' | 'error';
  currentVersion: string;
  latestVersion: string | null;
  tagName: string | null;
  updateAvailable: boolean;
  releaseNotes: string;
  releaseUrl: string;
  assetName: string | null;
  assetUrl: string | null;
  assetSize: number;
  expectedSha256: string | null;
  installKind: string;
  cachedPath: string | null;
  cached: boolean;
  percent: number;
  transferred: number;
  total: number;
  bytesPerSec: number;
  error: string | null;
}
interface GateLoomDesktopBridge {
  isDesktop: boolean;
  platform: string;
  pickFolder: () => Promise<string | null>;
  openExternal: (url: string) => Promise<void>;
  openDataDir: () => Promise<string>;
  clearCache: () => Promise<boolean>;
  minimizeWindow: () => Promise<void>;
  toggleMaximizeWindow: () => Promise<boolean>;
  closeWindow: () => Promise<void>;
  isWindowMaximized: () => Promise<boolean>;
  onWindowMaximized: (cb: (isMax: boolean) => void) => () => void;
  onFolderPicked: (cb: (folderPath: string) => void) => () => void;
  updater?: {
    getState: () => Promise<DesktopUpdaterState>;
    check: () => Promise<DesktopUpdaterState>;
    download: (opts?: { autoInstall?: boolean }) => Promise<DesktopUpdaterState>;
    cancel: () => Promise<DesktopUpdaterState>;
    install: () => Promise<DesktopUpdaterState>;
    onState: (cb: (state: DesktopUpdaterState) => void) => () => void;
  };
}
interface Window {
  gateloomDesktop?: GateLoomDesktopBridge;
}
