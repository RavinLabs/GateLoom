/// <reference types="vite/client" />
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
}
interface Window {
  gateloomDesktop?: GateLoomDesktopBridge;
}
