'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('gateloomDesktop', {
  isDesktop: true,
  platform: process.platform,
  pickFolder: () => ipcRenderer.invoke('gateloom:pick-folder'),
  openExternal: (url) => ipcRenderer.invoke('gateloom:open-external', url),
  openDataDir: () => ipcRenderer.invoke('gateloom:open-data-dir'),
  clearCache: () => ipcRenderer.invoke('gateloom:clear-cache'),
  getSecureToken: () => ipcRenderer.invoke('gateloom:secure-token-get'),
  setSecureToken: (token) => ipcRenderer.invoke('gateloom:secure-token-set', token),
  clearSecureToken: () => ipcRenderer.invoke('gateloom:secure-token-clear'),
  minimizeWindow: () => ipcRenderer.invoke('gateloom:win-minimize'),
  toggleMaximizeWindow: () => ipcRenderer.invoke('gateloom:win-maximize'),
  closeWindow: () => ipcRenderer.invoke('gateloom:win-close'),
  isWindowMaximized: () => ipcRenderer.invoke('gateloom:win-is-maximized'),
  onWindowMaximized: (cb) => {
    const handler = (_event, isMax) => cb(Boolean(isMax));
    ipcRenderer.on('gateloom:win-maximized', handler);
    return () => ipcRenderer.removeListener('gateloom:win-maximized', handler);
  },
  onFolderPicked: (cb) => {
    const handler = (_event, folderPath) => cb(folderPath);
    ipcRenderer.on('gateloom:folder-picked', handler);
    return () => ipcRenderer.removeListener('gateloom:folder-picked', handler);
  },
  onAuthCallback: (cb) => {
    const handler = (_event, code) => cb(String(code || ''));
    ipcRenderer.on('gateloom:auth-callback', handler);
    return () => ipcRenderer.removeListener('gateloom:auth-callback', handler);
  },
  updater: {
    getState: () => ipcRenderer.invoke('gateloom:updater-get-state'),
    check: () => ipcRenderer.invoke('gateloom:updater-check'),
    download: (opts) => ipcRenderer.invoke('gateloom:updater-download', opts || {}),
    cancel: () => ipcRenderer.invoke('gateloom:updater-cancel'),
    install: () => ipcRenderer.invoke('gateloom:updater-install'),
    onState: (cb) => {
      const handler = (_event, next) => cb(next);
      ipcRenderer.on('gateloom:updater-state', handler);
      return () => ipcRenderer.removeListener('gateloom:updater-state', handler);
    },
  },
});
