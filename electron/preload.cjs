const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desk', {
  list: () => ipcRenderer.invoke('desk:list'),
  read: name => ipcRenderer.invoke('desk:read', name),
  write: (name, data) => ipcRenderer.invoke('desk:write', name, data),
  remove: name => ipcRenderer.invoke('desk:remove', name),
});
