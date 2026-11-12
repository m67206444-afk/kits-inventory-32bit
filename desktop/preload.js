// Bridge for the report page: lets it ask the desktop app to save the page as a PDF file.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kitsDesktop', {
  savePdf: (fileName) => ipcRenderer.invoke('save-pdf', { fileName }),
});
