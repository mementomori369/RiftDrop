delete process.env.ELECTRON_ENABLE_LOGGING;
const fs = require('fs');
const path = require('path');
const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  shell,
  clipboard,
  Tray,
  Menu,
  nativeImage,
  Notification,
} = require('electron');
const Store = require('./store');
const EngineManager = require('./engine');
const QueueManager = require('./queueManager');
const AppUpdater = require('./updater');

let mainWindow = null;
let tray = null;
let store = null;
let engine = null;
let queue = null;
let updater = null;
let clipboardTimer = null;
let lastClipboardText = '';
let isQuitting = false;
let lastTrayMenuSignature = '';

process.on('uncaughtException', (err) => {
  console.error('[RiftDrop] Uncaught Exception:', err);
});

const isDev = !app.isPackaged;
const gotLock = isDev ? true : app.requestSingleInstanceLock();

if (!gotLock) {
  app.quit();
} else if (!isDev) {
  app.on('second-instance', () => {
    showMainWindow();
  });
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    if (store && engine && queue) createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function toggleMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
    return;
  }
  if (mainWindow.isVisible() && mainWindow.isFocused()) {
    mainWindow.hide();
  } else {
    showMainWindow();
  }
}

function resolveTrayIcon() {
  let buildDir = path.join(__dirname, '..', '..', 'build');
  if (buildDir.includes('app.asar') && !buildDir.includes('app.asar.unpacked')) {
    const unpackedDir = buildDir.replace('app.asar', 'app.asar.unpacked');
    if (fs.existsSync(unpackedDir)) {
      buildDir = unpackedDir;
    }
  }
  const isMac = process.platform === 'darwin';
  const filePath = path.join(buildDir, isMac ? 'trayTemplate.png' : 'tray-win.png');

  if (fs.existsSync(filePath)) {
    const img = nativeImage.createFromPath(filePath);
    if (isMac) img.setTemplateImage(true);
    return img;
  }
  const fallback = path.join(__dirname, '..', '..', 'build', 'icon.png');
  return nativeImage.createFromPath(fallback).resize({ width: 22, height: 22 });
}

function isEnLang() {
  return Boolean(store && store.getSettings().language === 'en');
}

function buildTrayContextMenu(stats) {
  const en = isEnLang();
  const s = stats || (queue ? queue.getStats() : { remaining: 0, active: 0, globalPaused: false });
  const pct = Math.round((s.overallProgress || 0) * 100);
  const statusLabel =
    s.remaining > 0
      ? s.globalPaused
        ? (en ? `Paused (${s.remaining} remaining)` : `一時停止中（残り ${s.remaining}件）`)
        : (en ? `Downloading (${s.remaining} left · ${pct}%)` : `ダウンロード中（残り ${s.remaining}件・${pct}%）`)
      : (en ? 'RiftDrop — Idle' : 'RiftDrop — 待機中');

  const isVisible = Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible());

  return Menu.buildFromTemplate([
    { label: statusLabel, enabled: false },
    { type: 'separator' },
    {
      label: isVisible
        ? (en ? 'Hide Window' : 'ウィンドウを隠す')
        : (en ? 'Show RiftDrop' : 'RiftDrop を表示'),
      click: () => {
        if (isVisible) mainWindow.hide();
        else showMainWindow();
      },
    },
    {
      label: en ? 'Download Link from Clipboard' : 'クリップボードのリンクをダウンロード',
      click: () => {
        showMainWindow();
        sendToRenderer('tray:quick-paste', {});
      },
    },
    {
      label: s.globalPaused
        ? (en ? 'Resume All Downloads' : 'ダウンロードをすべて再開')
        : (en ? 'Pause Downloads' : 'ダウンロードを一時停止'),
      enabled: s.remaining > 0 || s.paused > 0,
      click: () => {
        if (queue) {
          const updated = queue.toggleGlobalPause();
          sendToRenderer('queue:sync', { items: queue.getAll(), stats: updated });
        }
      },
    },
    {
      label: en ? 'Open Download Folder' : '保存先フォルダを開く',
      click: () => {
        const dir = store.getSettings().downloadDir;
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        shell.openPath(dir);
      },
    },
    {
      label: en ? 'Check for Updates...' : 'アップデートを確認...',
      click: () => {
        showMainWindow();
        sendToRenderer('tray:check-update', {});
      },
    },
    { type: 'separator' },
    {
      label: en ? 'Quit RiftDrop' : 'RiftDrop を終了',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
}

function createTray() {
  if (tray) return;
  try {
    const icon = resolveTrayIcon();
    tray = new Tray(icon);
    tray.setToolTip('RiftDrop — 待機中');

    tray.on('click', () => {
      toggleMainWindow();
    });

    tray.on('right-click', () => {
      const stats = queue ? queue.getStats() : null;
      tray.popUpContextMenu(buildTrayContextMenu(stats));
    });
  } catch (err) {
    console.error('[RiftDrop] Tray creation failed:', err);
  }
}

function updateSystemIndicators(stats) {
  if (!stats) return;
  const remaining = stats.remaining || 0;
  const pct = Math.round((stats.overallProgress || 0) * 100);
  const isMac = process.platform === 'darwin';

  // 1. Dock (macOS) & Taskbar (Windows) Progress Bar
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (remaining > 0) {
      const barVal = Math.max(0.03, Math.min(0.99, stats.overallProgress || 0.03));
      mainWindow.setProgressBar(barVal, {
        mode: stats.globalPaused ? 'paused' : 'normal',
      });
    } else {
      mainWindow.setProgressBar(-1);
    }
  }

  // 2. macOS Dock Badge Count
  if (isMac) {
    try {
      app.setBadgeCount(remaining);
    } catch (_) {}
  }

  // 3. Menu Bar / System Tray Tooltip & Title
  if (tray && !tray.isDestroyed()) {
    const en = isEnLang();
    if (remaining > 0) {
      tray.setToolTip(
        stats.globalPaused
          ? (en ? `RiftDrop — Paused (${remaining} left)` : `RiftDrop — 一時停止中（残り ${remaining}件）`)
          : (en ? `RiftDrop — ${remaining} left (${pct}%)` : `RiftDrop — 残り ${remaining}件 (${pct}%)`)
      );
      if (isMac) {
        tray.setTitle(stats.globalPaused ? ` ⏸${remaining}` : ` ${remaining}`);
      }
    } else {
      tray.setToolTip(en ? 'RiftDrop — Idle' : 'RiftDrop — 待機中');
      if (isMac) {
        tray.setTitle('');
      }
    }

    // Keep right-click menu signature light
    const sig = `${remaining}|${stats.globalPaused}|${Math.floor(pct / 5)}`;
    if (sig !== lastTrayMenuSignature) {
      lastTrayMenuSignature = sig;
    }
  }
}

function showCompletionNotification(summary) {
  const settings = store.getSettings();
  if (!settings.notifyOnComplete) return;
  if (!Notification.isSupported()) return;

  try {
    const en = isEnLang();
    const body =
      summary.succeeded === 0 && summary.failed > 0
        ? (en
            ? `Download failed (${summary.failed} item(s)): ${summary.lastError || 'Check error details'}`
            : `ダウンロード失敗（${summary.failed}件）：${summary.lastError || 'エラー詳細を確認してください'}`)
        : summary.failed > 0
        ? (en
            ? `Queue finished: ${summary.succeeded} completed / ${summary.failed} failed`
            : `キュー完了：成功 ${summary.succeeded}件 / 失敗 ${summary.failed}件`)
        : summary.succeeded === 0 && summary.skipped > 0
        ? (en
            ? `Skipped ${summary.skipped} already-downloaded item(s)`
            : `重複スキップ：${summary.skipped}件`)
        : (en
            ? `${summary.succeeded} download${summary.succeeded === 1 ? '' : 's'} completed`
            : `${summary.succeeded}件のダウンロードが完了しました`);

    const notif = new Notification({
      title: 'RiftDrop',
      body,
      silent: true, // Let RiftDrop's custom minimal chime play cleanly without OS double-sound
    });
    notif.on('click', () => showMainWindow());
    notif.show();
  } catch (err) {
    console.error('[RiftDrop] Notification error:', err);
  }
}

function showUpdateAvailableNotification(u) {
  if (!u || !u.latestVersion) return;
  const winVisible = Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && mainWindow.isFocused());
  if (winVisible) return; // Modal is already visible directly in app
  if (!Notification.isSupported()) return;

  try {
    const en = isEnLang();
    const srcLabel = u.source === 'conoha' ? 'ConoHa' : 'GitHub';
    const notif = new Notification({
      title: en ? `RiftDrop v${u.latestVersion} Available` : `RiftDrop v${u.latestVersion} が配信されました`,
      body: en
        ? `Update found on ${srcLabel}. Click to review & install.`
        : `${srcLabel}サーバーに新しいバージョンがあります。クリックして更新を確認できます。`,
    });
    notif.on('click', () => {
      showMainWindow();
      sendToRenderer('tray:check-update', { openModalOnly: true });
    });
    notif.show();
  } catch (err) {
    console.error('[RiftDrop] Update notification error:', err);
  }
}

function createWindow() {
  const settings = store.getSettings();
  const bounds = settings.windowBounds || { width: 1080, height: 740 };
  const isMac = process.platform === 'darwin';

  mainWindow = new BrowserWindow({
    width: Math.max(820, bounds.width || 1080),
    height: Math.max(580, bounds.height || 740),
    minWidth: 920,
    minHeight: 540,
    backgroundColor: '#0A0C10',
    show: false,
    frame: isMac,
    titleBarStyle: isMac ? 'hiddenInset' : undefined,
    trafficLightPosition: isMac ? { x: 16, y: 20 } : undefined,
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
    if (engine.needsSetup()) {
      engine.ensureOrUpdate({ force: false }, (progress) => {
        sendToRenderer('engine:progress', progress);
      });
    }
    if (queue) {
      updateSystemIndicators(queue.getStats());
    }
    if (updater) {
      updater.startAutoSchedule();
    }
  });

  mainWindow.on('close', (e) => {
    if (updater && updater.hasStartedInstall()) {
      isQuitting = true;
      return;
    }
    if (!isQuitting && store && store.getSettings().minimizeToTray && tray) {
      e.preventDefault();
      mainWindow.hide();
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
  ipcMain.on('window:minimize', () => mainWindow && mainWindow.minimize());
  ipcMain.on('window:maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.on('window:close', () => mainWindow && mainWindow.close());

  ipcMain.handle('settings:get', () => store.getSettings());
  ipcMain.handle('settings:update', (_e, partial) => {
    const updated = store.updateSettings(partial);
    syncClipboardMonitor();
    if (partial && ('maxConcurrent' in partial || 'preventSleep' in partial)) {
      queue.pump();
    }
    if (partial && 'language' in partial && queue) {
      updateSystemIndicators(queue.getStats());
    }
    if (partial && 'autoCheckUpdate' in partial && updater) {
      updater.syncSchedule();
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

  ipcMain.handle('engine:status', () => engine.getStatus());
  ipcMain.handle('engine:diagnose', () => engine.runDiagnostics());
  ipcMain.handle('debug:open-log', async () => {
    const logPath = path.join(store.userDataDir, 'last-download-debug.log');
    if (fs.existsSync(logPath)) {
      await shell.openPath(logPath);
      return { ok: true, path: logPath };
    }
    await shell.openPath(store.userDataDir);
    return { ok: false, path: store.userDataDir };
  });
  ipcMain.handle('engine:update', (_e, opts) =>
    engine.ensureOrUpdate(opts || { force: true }, (progress) => {
      sendToRenderer('engine:progress', progress);
    })
  );

  ipcMain.handle('queue:get', () => ({
    items: queue.getAll(),
    stats: queue.getStats(),
  }));
  ipcMain.handle('queue:analyze', (_e, text) => queue.analyzeInput(text));
  ipcMain.handle('queue:add', (_e, { entries, options }) => queue.addUrls(entries, options));
  ipcMain.handle('queue:pause-item', (_e, id) => { queue.pauseItem(id); return true; });
  ipcMain.handle('queue:resume-item', (_e, id) => { queue.resumeItem(id); return true; });
  ipcMain.handle('queue:remove-item', (_e, id) => { queue.removeItem(id); return true; });
  ipcMain.handle('queue:remove-items', (_e, ids) => queue.removeItems(ids));
  ipcMain.handle('queue:prioritize-item', (_e, id) => { queue.prioritizeItem(id); return true; });
  ipcMain.handle('queue:toggle-global-pause', () => queue.toggleGlobalPause());
  ipcMain.handle('queue:retry-failed', () => { queue.retryAllFailed(); return true; });
  ipcMain.handle('queue:clear-completed', () => { queue.clearCompleted(); return true; });
  ipcMain.handle('queue:clear-all', () => { queue.clearAll(); return true; });

  ipcMain.handle('updater:state', () => updater.getState());
  ipcMain.handle('updater:check', (_e, opts) => updater.checkForUpdates(opts || { silent: false }));
  ipcMain.handle('updater:download', () => updater.downloadUpdate());
  ipcMain.handle('updater:cancel', () => updater.cancelDownload());
  ipcMain.handle('updater:open', () => updater.openDownloadedUpdate());
  ipcMain.handle('updater:open-folder', () => updater.showUpdateFolder());
  ipcMain.handle('updater:quit-for-install', () => {
    isQuitting = true;
    if (updater) updater.stopInstallTicker();
    setTimeout(() => app.quit(), 80);
    return true;
  });

  ipcMain.handle('clipboard:read', () => (clipboard.readText() || '').trim());
}

if (gotLock) {
  app.whenReady().then(() => {
    console.log(`[RiftDrop] Started (v${app.getVersion()}, mode=${isDev ? 'dev' : 'packaged'})`);
    store = new Store();
    engine = new EngineManager(store);
    queue = new QueueManager(store, engine, sendToRenderer, {
      onStatsChange: (stats) => updateSystemIndicators(stats),
      onAllCompleted: (summary) => showCompletionNotification(summary),
    });
    updater = new AppUpdater(store, sendToRenderer, {
      onDownloadProgress: (val) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.setProgressBar(val);
        }
      },
      onUpdateAvailable: (u) => {
        showUpdateAvailableNotification(u);
      },
    });

    registerIpc();
    createTray();
    createWindow();
    syncClipboardMonitor();

    app.on('activate', () => {
      showMainWindow();
    });
  });

  app.on('before-quit', () => {
    isQuitting = true;
    if (clipboardTimer) clearInterval(clipboardTimer);
    if (updater) {
      updater.stopAutoSchedule();
      updater.stopInstallTicker();
    }
    if (queue) queue.shutdown();
    if (process.platform === 'darwin') {
      try { app.setBadgeCount(0); } catch (_) {}
    }
    if (tray && !tray.isDestroyed()) {
      tray.destroy();
      tray = null;
    }
  });

  app.on('window-all-closed', () => {
    if (!store || !store.getSettings().minimizeToTray) {
      if (isDev || process.platform !== 'darwin') {
        app.quit();
      }
    }
  });
}
