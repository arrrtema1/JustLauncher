const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  listProfiles: () => ipcRenderer.invoke('profiles:list'),
  getMinecraftVersions: (forceRefresh = false) => ipcRenderer.invoke('minecraft:versions', forceRefresh),
  createProfile: (profile) => ipcRenderer.invoke('profiles:create', profile),
  selectProfile: (id) => ipcRenderer.invoke('profiles:select', id),
  deleteProfile: (id) => ipcRenderer.invoke('profiles:delete', id),
  launchProfile: (id) => ipcRenderer.invoke('profiles:launch', id),
  openExternalLink: (url) => ipcRenderer.invoke('open-external-link', url)
});
