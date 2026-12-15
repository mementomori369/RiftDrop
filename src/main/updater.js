const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { URL } = require('url');
const { app, shell } = require('electron');

function parseVersion(v) {
  return String(v || '0.0.0')
    .trim()
    .replace(/^v/i, '')
    .split(/[-+]/)[0]
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
}

function isNewerVersion(remoteVer, currentVer) {
  const r = parseVersion(remoteVer);
  const c = parseVersion(currentVer);
  const len = Math.max(r.length, c.length, 3);
  for (let i = 0; i < len; i++) {
    const rv = r[i] || 0;
    const cv = c[i] || 0;
    if (rv > cv) return true;
    if (rv < cv) return false;
  }
  return false;
}

function getPlatformKey() {
  if (process.platform === 'darwin') {
    return process.arch === 'arm64' ? 'mac-arm64' : 'mac-x64';
  }
  if (process.platform === 'win32') {
    return 'win-x64';
  }
  return `${process.platform}-${process.arch}`;
}

function resolveDownloadUrl(manifestUrl, rawDownloadUrl) {
  if (!rawDownloadUrl) return '';
  try {
    return new URL(rawDownloadUrl, manifestUrl).toString();
  } catch {
    return String(rawDownloadUrl);
  }
}

class AppUpdater {
  constructor(store, emitFn, hooks = {}) {
    this.store = store;
    this.emit = emitFn;
    this.onDownloadProgress = typeof hooks.onDownloadProgress === 'function'
      ? hooks.onDownloadProgress
      : () => {};

    this.currentVersion = app.getVersion();
    this.activeReq = null;
    this.cancelled = false;
    this.state = {
      status: 'idle', // idle | checking | available | up-to-date | downloading | downloaded | error
      currentVersion: this.currentVersion,
      latestVersion: '',
      releaseDate: '',
      notes: '',
      notesEn: '',
      downloadUrl: '',
      downloadedPath: '',
      percent: 0,
      transferredBytes: 0,
      totalBytes: 0,
      speedBps: 0,
      error: '',
      silent: false,
    };
  }

  getState() {
    return { ...this.state };
  }

  _updateState(partial) {
    this.state = { ...this.state, ...partial, currentVersion: this.currentVersion };
    this.emit('updater:status', this.getState());
  }

  _getManifestUrl() {
    const raw = (this.store.getSettings().updateServerUrl || '').trim();
    if (!raw) return '';
    if (!/^https?:\/\//i.test(raw)) return '';
    if (raw.endsWith('/')) return `${raw}latest.json`;
    if (!raw.toLowerCase().endsWith('.json') && !raw.includes('?')) {
      return `${raw}/latest.json`;
    }
    return raw;
  }

  _fetchJson(urlStr, redirectCount = 0) {
    return new Promise((resolve, reject) => {
      if (redirectCount > 6) {
        return reject(new Error('Redirect limit exceeded'));
      }
      let parsed;
      try {
        parsed = new URL(urlStr);
      } catch {
        return reject(new Error('Invalid update server URL'));
      }

      const lib = parsed.protocol === 'https:' ? https : http;
      const sep = parsed.search ? '&' : '?';
      const bustUrl = `${urlStr}${sep}_t=${Date.now()}`;

      const req = lib.get(
        bustUrl,
        {
          headers: {
            'User-Agent': `RiftDrop/${this.currentVersion}`,
            'Cache-Control': 'no-cache',
            Accept: 'application/json',
          },
          timeout: 15000,
        },
        (res) => {
          if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            res.resume();
            const nextUrl = new URL(res.headers.location, urlStr).toString();
            return resolve(this._fetchJson(nextUrl, redirectCount + 1));
          }
          if (res.statusCode !== 200) {
            res.resume();
            return reject(new Error(`HTTP ${res.statusCode}`));
          }
          let raw = '';
          res.setEncoding('utf-8');
          res.on('data', (chunk) => {
            raw += chunk;
            if (raw.length > 1024 * 1024) {
              req.destroy(new Error('Manifest too large'));
            }
          });
          res.on('end', () => {
            try {
              const json = JSON.parse(raw);
              resolve(json);
            } catch {
              reject(new Error('INVALID_MANIFEST_JSON'));
            }
          });
        }
      );

      req.on('timeout', () => {
        req.destroy(new Error('TIMEOUT'));
      });
      req.on('error', (err) => reject(err));
    });
  }

  async checkForUpdates({ silent = false } = {}) {
    if (this.state.status === 'checking' || this.state.status === 'downloading') {
      return this.getState();
    }

    const manifestUrl = this._getManifestUrl();
    if (!manifestUrl) {
      this._updateState({
        status: 'error',
        error: 'NO_SERVER_URL',
        percent: 0,
        silent,
      });
      return this.getState();
    }

    this._updateState({
      status: 'checking',
      error: '',
      percent: 0,
      transferredBytes: 0,
      totalBytes: 0,
      speedBps: 0,
      silent,
    });

    try {
      const manifest = await this._fetchJson(manifestUrl);
      const latestVersion = String(manifest.version || '').trim().replace(/^v/i, '');
      if (!latestVersion) {
        throw new Error('INVALID_MANIFEST_VERSION');
      }

      const platformKey = getPlatformKey();
      const downloads = manifest.downloads || {};
      const rawDl = downloads[platformKey] || manifest.url || '';
      const downloadUrl = resolveDownloadUrl(manifestUrl, rawDl);

      if (isNewerVersion(latestVersion, this.currentVersion)) {
        this._updateState({
          status: 'available',
          latestVersion,
          releaseDate: String(manifest.releaseDate || ''),
          notes: String(manifest.notes || ''),
          notesEn: String(manifest.notesEn || manifest.notes || ''),
          downloadUrl,
          downloadedPath: '',
          percent: 0,
          error: '',
          silent,
        });
      } else {
        this._updateState({
          status: 'up-to-date',
          latestVersion,
          releaseDate: String(manifest.releaseDate || ''),
          notes: String(manifest.notes || ''),
          notesEn: String(manifest.notesEn || manifest.notes || ''),
          downloadUrl,
          percent: 100,
          error: '',
          silent,
        });
      }
    } catch (err) {
      this._updateState({
        status: 'error',
        error: err && err.message ? err.message : 'CHECK_FAILED',
        percent: 0,
        silent,
      });
    }

    return this.getState();
  }

  async downloadUpdate() {
    if (this.state.status === 'downloading') {
      return this.getState();
    }

    const urlStr = this.state.downloadUrl;
    if (!urlStr || !/^https?:\/\//i.test(urlStr)) {
      this._updateState({
        status: 'error',
        error: 'NO_PLATFORM_FILE',
        percent: 0,
        silent: false,
      });
      return this.getState();
    }

    const parsed = new URL(urlStr);
    const defaultExt = process.platform === 'darwin' ? '.dmg' : '.zip';
    const rawBase = path.basename(parsed.pathname) || `RiftDrop-v${this.state.latestVersion}${defaultExt}`;
    const safeName = rawBase.replace(/[<>:"/\\|?*]+/g, '_');

    const targetDir = app.getPath('downloads');
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }
    const destPath = path.join(targetDir, safeName);
    const partPath = `${destPath}.part`;

    this.cancelled = false;
    this._updateState({
      status: 'downloading',
      percent: 0,
      transferredBytes: 0,
      totalBytes: 0,
      speedBps: 0,
      downloadedPath: '',
      error: '',
      silent: false,
    });
    this.onDownloadProgress(0.02);

    try {
      await this._downloadFile(urlStr, partPath, 0);
      if (this.cancelled) {
        try { if (fs.existsSync(partPath)) fs.unlinkSync(partPath); } catch (_) {}
        this.onDownloadProgress(-1);
        this._updateState({
          status: 'available',
          percent: 0,
          transferredBytes: 0,
          totalBytes: 0,
          speedBps: 0,
        });
        return this.getState();
      }

      if (fs.existsSync(destPath)) {
        try { fs.unlinkSync(destPath); } catch (_) {}
      }
      fs.renameSync(partPath, destPath);

      this.onDownloadProgress(-1);
      this._updateState({
        status: 'downloaded',
        percent: 100,
        speedBps: 0,
        downloadedPath: destPath,
        error: '',
      });
    } catch (err) {
      try { if (fs.existsSync(partPath)) fs.unlinkSync(partPath); } catch (_) {}
      this.onDownloadProgress(-1);
      if (this.cancelled) {
        this._updateState({
          status: 'available',
          percent: 0,
          transferredBytes: 0,
          totalBytes: 0,
          speedBps: 0,
        });
      } else {
        this._updateState({
          status: 'error',
          error: err && err.message ? err.message : 'DOWNLOAD_FAILED',
          percent: 0,
          speedBps: 0,
        });
      }
    } finally {
      this.activeReq = null;
    }

    return this.getState();
  }

  _downloadFile(urlStr, partPath, redirectCount) {
    return new Promise((resolve, reject) => {
      if (redirectCount > 6) {
        return reject(new Error('Redirect limit exceeded'));
      }
      const parsed = new URL(urlStr);
      const lib = parsed.protocol === 'https:' ? https : http;

      const req = lib.get(
        urlStr,
        {
          headers: { 'User-Agent': `RiftDrop/${this.currentVersion}` },
          timeout: 30000,
        },
        (res) => {
          if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            res.resume();
            const nextUrl = new URL(res.headers.location, urlStr).toString();
            return resolve(this._downloadFile(nextUrl, partPath, redirectCount + 1));
          }
          if (res.statusCode !== 200) {
            res.resume();
            return reject(new Error(`HTTP ${res.statusCode}`));
          }

          const totalBytes = parseInt(res.headers['content-length'] || '0', 10) || 0;
          let transferredBytes = 0;
          let lastEmitTime = Date.now();
          let lastBytes = 0;

          const out = fs.createWriteStream(partPath);

          res.on('data', (chunk) => {
            if (this.cancelled) {
              req.destroy();
              out.destroy();
              return;
            }
            transferredBytes += chunk.length;
            const now = Date.now();
            const dt = now - lastEmitTime;
            if (dt >= 120) {
              const speedBps = Math.round(((transferredBytes - lastBytes) * 1000) / Math.max(1, dt));
              lastEmitTime = now;
              lastBytes = transferredBytes;
              const pct = totalBytes > 0
                ? Math.min(99, Math.round((transferredBytes / totalBytes) * 100))
                : 0;
              this.onDownloadProgress(totalBytes > 0 ? Math.max(0.02, Math.min(0.99, transferredBytes / totalBytes)) : 0.5);
              this._updateState({
                status: 'downloading',
                percent: pct,
                transferredBytes,
                totalBytes,
                speedBps,
              });
            }
          });

          res.pipe(out);

          out.on('finish', () => {
            out.close(() => resolve());
          });
          out.on('error', (err) => reject(err));
          res.on('error', (err) => reject(err));
        }
      );

      this.activeReq = req;
      req.on('timeout', () => req.destroy(new Error('TIMEOUT')));
      req.on('error', (err) => reject(err));
    });
  }

  cancelDownload() {
    this.cancelled = true;
    if (this.activeReq) {
      try { this.activeReq.destroy(); } catch (_) {}
      this.activeReq = null;
    }
    this.onDownloadProgress(-1);
    return true;
  }

  async openDownloadedUpdate() {
    const filePath = this.state.downloadedPath;
    if (!filePath || !fs.existsSync(filePath)) {
      return { ok: false, error: 'FILE_NOT_FOUND' };
    }
    if (process.platform === 'darwin') {
      await shell.openPath(filePath);
    } else {
      shell.showItemInFolder(filePath);
    }
    return { ok: true, path: filePath };
  }
}

module.exports = AppUpdater;
