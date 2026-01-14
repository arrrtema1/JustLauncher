const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  startGame: (command) => ipcRenderer.invoke('startGame', command),
  openExternalLink: (url) => ipcRenderer.invoke('open-external-link', url),
  downloadVersion: (versionId) => ipcRenderer.invoke('download-version', versionId)
});