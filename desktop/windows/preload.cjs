/**
 * Narrow, explicit bridge between the LoftLife page and the Windows shell.
 * The page never receives Node or Electron APIs, only these calls.
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('LoftLifeDesktop', {
  isNative: true,
  platform: 'win32',
  version: process.versions.electron ? `electron-${process.versions.electron}` : 'windows',
  toggleFullscreen: () => ipcRenderer.invoke('loftlife:toggle-fullscreen'),
  openLogs: () => ipcRenderer.invoke('loftlife:open-logs'),
  reloadConfig: () => ipcRenderer.invoke('loftlife:reload-config'),
});
