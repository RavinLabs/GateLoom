/// <reference types="vite/client" />
interface GateLoomDesktopBridge {
  isDesktop: boolean;
  platform: string;
  pickFolder: () => Promise<string | null>;
  openExternal: (url: string) => Promise<void>;
  openDataDir: () => Promise<string>;
  clearCache: () => Promise<boolean>;
  onFolderPicked: (cb: (folderPath: string) => void) => () => void;
}
interface Window {
  gateloomDesktop?: GateLoomDesktopBridge;
}
