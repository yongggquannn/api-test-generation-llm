const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  validateSpec: (content) => ipcRenderer.invoke('validate-spec', content)
});
