const fs = require('fs');
const path = require('path');
const { app } = require('electron');

function getDefaultSettings() {
  return {
    downloadDir: path.join(app.getPath('downloads'), 'RiftDrop'),
    maxConcurrent: 5,
    format: 'original',        // original | mp4 | mp3 | wav | flac | m4a
    maxResolution: 'best',     // best | 2160 | 1440 | 1080 | 720
    audioBitrate: '320K',      // 320K | 256K | 192K | 128K
    theme: 'cyan',             // cyan | lime | magenta | violet | amber | emerald | crimson | blue | sakura | ice
    fontSize: 'md',            // sm | md | lg | xl
    language: 'ja',            // ja | en
    playlistBehavior: 'ask',   // ask | single | playlist
    autoSubfolder: true,
    settingsSchemaVersion: 2,
    skipDuplicates: false,
    embedMetadata: true,
    embedThumbnail: true,
    embedChapters: true,
    embedSubs: false,
    preventSleep: true,
    speedLimit: '0',           // '0' | '5M' | '10M' | '20M' | '50M'
    clipboardMonitor: false,
    clipboardAutoAdd: false,
    ytdlpChannel: 'nightly',   // nightly | stable
    cookiesBrowser: 'none',    // none | chrome | brave | edge | firefox | safari
    autoStart: true,
    minimizeToTray: true,
    notifyOnComplete: true,
    soundOnComplete: true,
    updateSource: 'conoha-first', // conoha-first | conoha | github
    updateServerUrl: 'https://arayashiki.link/riftdrop/latest.json',
    autoCheckUpdate: true,
    autoPromptUpdate: true,
    skippedUpdateVersion: '',
    windowBounds: { width: 1080, height: 740 },
  };
}

class Store {
  constructor() {
    this.userDataDir = app.getPath('userData');
    this.settingsPath = path.join(this.userDataDir, 'settings.json');
    this.queuePath = path.join(this.userDataDir, 'queue.json');
    this.archivePath = path.join(this.userDataDir, 'download-archive.txt');
    this.settings = this._loadSettings();
    this._queueSaveTimer = null;
    this._pendingQueueData = null;
  }

  _ensureDir(dirPath) {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  }

  _atomicWriteJson(filePath, data) {
    try {
      this._ensureDir(path.dirname(filePath));
      const tmpPath = `${filePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
      fs.renameSync(tmpPath, filePath);
    } catch (err) {
      console.error('[Store] Failed to write:', filePath, err);
    }
  }

  _loadSettings() {
    const defaults = getDefaultSettings();
    try {
      if (fs.existsSync(this.settingsPath)) {
        const raw = fs.readFileSync(this.settingsPath, 'utf-8');
        const parsed = JSON.parse(raw);
        const merged = { ...defaults, ...parsed };
        if ((Number(parsed.settingsSchemaVersion) || 1) < 2) {
          merged.skipDuplicates = false;
          merged.settingsSchemaVersion = 2;
          this._atomicWriteJson(this.settingsPath, merged);
        }
        return merged;
      }
    } catch (err) {
      console.error('[Store] Failed to load settings, using defaults:', err);
    }
    return defaults;
  }

  getSettings() {
    return { ...this.settings };
  }

  updateSettings(partial) {
    this.settings = { ...this.settings, ...partial };
    this._atomicWriteJson(this.settingsPath, this.settings);
    return this.getSettings();
  }

  loadQueue() {
    try {
      if (fs.existsSync(this.queuePath)) {
        const raw = fs.readFileSync(this.queuePath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.map((item) => {
            // Convert in-flight tasks from previous crash/exit into paused/queued safely
            if (item.status === 'downloading' || item.status === 'merging') {
              return {
                ...item,
                status: 'queued',
                speed: '',
                eta: '',
                statusText: '再開待機中',
              };
            }
            return item;
          });
        }
      }
    } catch (err) {
      console.error('[Store] Failed to load queue:', err);
    }
    return [];
  }

  saveQueueDebounced(items) {
    this._pendingQueueData = items;
    if (this._queueSaveTimer) {
      clearTimeout(this._queueSaveTimer);
    }
    this._queueSaveTimer = setTimeout(() => {
      this._queueSaveTimer = null;
      if (this._pendingQueueData) {
        this._atomicWriteJson(this.queuePath, this._pendingQueueData);
        this._pendingQueueData = null;
      }
    }, 500);
  }

  flushQueue(items) {
    if (this._queueSaveTimer) {
      clearTimeout(this._queueSaveTimer);
      this._queueSaveTimer = null;
    }
    const target = items || this._pendingQueueData;
    if (target) {
      this._atomicWriteJson(this.queuePath, target);
      this._pendingQueueData = null;
    }
  }

  getArchivePath() {
    this._ensureDir(this.userDataDir);
    return this.archivePath;
  }

  clearArchive() {
    try {
      if (fs.existsSync(this.archivePath)) {
        fs.unlinkSync(this.archivePath);
      }
      return true;
    } catch (err) {
      console.error('[Store] Failed to clear archive:', err);
      return false;
    }
  }
}

module.exports = Store;
