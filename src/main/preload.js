const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('riftApi', {
  platform: process.platform,
  appVersion: '1.3.2',

  // Window controls (Windows frameless)
  windowMinimize: () => ipcRenderer.send('window:minimize'),
  windowMaximize: () => ipcRenderer.send('window:maximize'),
  windowClose: () => ipcRenderer.send('window:close'),

  // Settings & System
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (partial) => ipcRenderer.invoke('settings:update', partial),
  chooseDirectory: () => ipcRenderer.invoke('dialog:choose-dir'),
  openPath: (targetPath) => ipcRenderer.invoke('shell:open-path', targetPath),
  showItemInFolder: (filePath) => ipcRenderer.invoke('shell:show-item', filePath),
  clearArchive: () => ipcRenderer.invoke('archive:clear'),

  // Engine (yt-dlp + Deno + FFmpeg)
  getEngineStatus: () => ipcRenderer.invoke('engine:status'),
  updateEngine: (opts) => ipcRenderer.invoke('engine:update', opts),

  // Queue
  getQueue: () => ipcRenderer.invoke('queue:get'),
  analyzeInput: (text) => ipcRenderer.invoke('queue:analyze', text),
  addUrls: (entries, options) => ipcRenderer.invoke('queue:add', { entries, options }),
  pauseItem: (id) => ipcRenderer.invoke('queue:pause-item', id),
  resumeItem: (id) => ipcRenderer.invoke('queue:resume-item', id),
  removeItem: (id) => ipcRenderer.invoke('queue:remove-item', id),
  prioritizeItem: (id) => ipcRenderer.invoke('queue:prioritize-item', id),
  toggleGlobalPause: () => ipcRenderer.invoke('queue:toggle-global-pause'),
  retryAllFailed: () => ipcRenderer.invoke('queue:retry-failed'),
  clearCompleted: () => ipcRenderer.invoke('queue:clear-completed'),
  clearAll: () => ipcRenderer.invoke('queue:clear-all'),

  // Clipboard
  readClipboard: () => ipcRenderer.invoke('clipboard:read'),

  // Events from Main
  on: (channel, handler) => {
    const allowed = new Set([
      'engine:progress',
      'queue:added',
      'queue:batch-update',
      'queue:sync',
      'queue:resolving',
      'clipboard:url',
      'queue:all-completed',
      'tray:quick-paste',
    ]);
    if (!allowed.has(channel)) return () => {};
    const listener = (_event, payload) => handler(payload);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
});
