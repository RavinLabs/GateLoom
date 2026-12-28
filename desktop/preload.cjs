'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('gateloomDesktop', {
  isDesktop: true,
  platform: process.platform,
  pickFolder: () => ipcRenderer.invoke('gateloom:pick-folder'),
  openExternal: (url) => ipcRenderer.invoke('gateloom:open-external', url),
  onFolderPicked: (cb) => {
    const handler = (_event, folderPath) => cb(folderPath);
    ipcRenderer.on('gateloom:folder-picked', handler);
    return () => ipcRenderer.removeListener('gateloom:folder-picked', handler);
  },
});
