// Bridge for the settings window (setup.html) only.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('setup', {
  get: () => ipcRenderer.invoke('setup:get'),
  save: v => ipcRenderer.invoke('setup:save', v),
});
