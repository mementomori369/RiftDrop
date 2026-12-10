const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, ipcMain, dialog, shell, clipboard } = require('electron');
const Store = require('./store');
const EngineManager = require('./engine');
const QueueManager = require('./queueManager');

let mainWindow = null;
let store = null;
let engine = null;
let queue = null;
let clipboardTimer = null;
let lastClipboardText = '';

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function createWindow() {
  const settings = store.getSettings();
  const bounds = settings.windowBounds || { width: 1080, height: 740 };
  const isMac = process.platform === 'darwin';

  mainWindow = new BrowserWindow({
    width: Math.max(820, bounds.width || 1080),
    height: Math.max(580, bounds.height || 740),
    minWidth: 780,
    minHeight: 540,
    backgroundColor: '#0A0C10',
    show: false,
    frame: isMac,
    titleBarStyle: isMac ? 'hiddenInset' : 'hidden',
    trafficLightPosition: isMac ? { x: 16, y: 16 } : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    // Auto-setup engine if yt-dlp or deno is missing
    if (!engine.isReady() || !engine.hasDeno()) {
      engine.ensureOrUpdate({ force: false }, (progress) => {
        sendToRenderer('engine:progress', progress);
      });
    }
  });

  let resizeTimer = null;
  mainWindow.on('resize', () => {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isMaximized()) {
        const [width, height] = mainWindow.getSize();
        store.updateSettings({ windowBounds: { width, height } });
      }
    }, 400);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function syncClipboardMonitor() {
  const settings = store.getSettings();
  if (settings.clipboardMonitor && !clipboardTimer) {
    lastClipboardText = clipboard.readText() || '';
    clipboardTimer = setInterval(() => {
      try {
        const text = (clipboard.readText() || '').trim();
        if (!text || text === lastClipboardText) return;
        lastClipboardText = text;
        if (/^https?:\/\/(www\.|m\.|music\.)?(youtube\.com|youtu\.be|vimeo\.com|soundcloud\.com|twitch\.tv|x\.com|twitter\.com|tiktok\.com|nicovideo\.jp)\//i.test(text)) {
          sendToRenderer('clipboard:url', {
            url: text,
            autoAdd: Boolean(store.getSettings().clipboardAutoAdd),
          });
        }
      } catch (_) {}
    }, 900);
  } else if (!settings.clipboardMonitor && clipboardTimer) {
    clearInterval(clipboardTimer);
    clipboardTimer = null;
  }
}

function registerIpc() {
  // Window controls
  ipcMain.on('window:minimize', () => mainWindow && mainWindow.minimize());
  ipcMain.on('window:maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.on('window:close', () => mainWindow && mainWindow.close());

  // Settings
  ipcMain.handle('settings:get', () => store.getSettings());
  ipcMain.handle('settings:update', (_e, partial) => {
    const updated = store.updateSettings(partial);
    syncClipboardMonitor();
    if (partial && ('maxConcurrent' in partial || 'preventSleep' in partial)) {
      queue.pump();
    }
    return updated;
  });

  ipcMain.handle('dialog:choose-dir', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory', 'createDirectory'],
      defaultPath: store.getSettings().downloadDir,
    });
    if (res.canceled || !res.filePaths.length) return null;
    const selected = res.filePaths[0];
    store.updateSettings({ downloadDir: selected });
    return selected;
  });

  ipcMain.handle('shell:open-path', async (_e, targetPath) => {
    const p = targetPath || store.getSettings().downloadDir;
    if (!fs.existsSync(p)) {
      fs.mkdirSync(p, { recursive: true });
    }
    await shell.openPath(p);
    return true;
  });

  ipcMain.handle('shell:show-item', (_e, filePath) => {
    if (filePath && fs.existsSync(filePath)) {
      shell.showItemInFolder(filePath);
      return true;
    }
    const dir = store.getSettings().downloadDir;
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    shell.openPath(dir);
    return true;
  });

  ipcMain.handle('archive:clear', () => store.clearArchive());

  // Engine
  ipcMain.handle('engine:status', () => engine.getStatus());
  ipcMain.handle('engine:update', (_e, opts) =>
    engine.ensureOrUpdate(opts || { force: true }, (progress) => {
      sendToRenderer('engine:progress', progress);
    })
  );

  // Queue
  ipcMain.handle('queue:get', () => ({
    items: queue.getAll(),
    stats: queue.getStats(),
  }));
  ipcMain.handle('queue:analyze', (_e, text) => queue.analyzeInput(text));
  ipcMain.handle('queue:add', (_e, { entries, options }) => queue.addUrls(entries, options));
  ipcMain.handle('queue:pause-item', (_e, id) => { queue.pauseItem(id); return true; });
  ipcMain.handle('queue:resume-item', (_e, id) => { queue.resumeItem(id); return true; });
  ipcMain.handle('queue:remove-item', (_e, id) => { queue.removeItem(id); return true; });
  ipcMain.handle('queue:prioritize-item', (_e, id) => { queue.prioritizeItem(id); return true; });
  ipcMain.handle('queue:toggle-global-pause', () => queue.toggleGlobalPause());
  ipcMain.handle('queue:retry-failed', () => { queue.retryAllFailed(); return true; });
  ipcMain.handle('queue:clear-completed', () => { queue.clearCompleted(); return true; });
  ipcMain.handle('queue:clear-all', () => { queue.clearAll(); return true; });

  ipcMain.handle('clipboard:read', () => (clipboard.readText() || '').trim());
}

app.whenReady().then(() => {
  store = new Store();
  engine = new EngineManager(store);
  queue = new QueueManager(store, engine, sendToRenderer);

  registerIpc();
  createWindow();
  syncClipboardMonitor();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', () => {
  if (clipboardTimer) clearInterval(clipboardTimer);
  if (queue) queue.shutdown();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
