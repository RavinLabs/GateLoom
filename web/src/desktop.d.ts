/// <reference types="vite/client" />

interface GateLoomDesktopBridge {
  isDesktop: boolean;
  platform: string;
  pickFolder: () => Promise<string | null>;
  openExternal: (url: string) => Promise<void>;
  onFolderPicked: (cb: (folderPath: string) => void) => () => void;
}

interface Window {
  gateloomDesktop?: GateLoomDesktopBridge;
}
