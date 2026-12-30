const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('electronAPI', {
  getSettings: () => ipcRenderer.invoke('get-settings'),
  saveSettings: (settings) => ipcRenderer.invoke('save-settings', settings),
  launchGame: (options) => ipcRenderer.invoke('launch-game', options),
  openExternalLink: (url) => ipcRenderer.invoke('open-external-link', url),
  getLogPath: () => ipcRenderer.invoke('get-log-path'),
  openLogFolder: () => ipcRenderer.invoke('open-log-folder'),
  onProgress: (callback) => subscribe('launcher-progress', callback),
  onStatus: (callback) => subscribe('launcher-status', callback),
  onLog: (callback) => subscribe('launcher-log', callback)
});
