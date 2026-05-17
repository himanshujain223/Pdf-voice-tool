const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pdfVoiceTool', {
  processPdf: (payload) => ipcRenderer.invoke('process-pdf', payload)
});
