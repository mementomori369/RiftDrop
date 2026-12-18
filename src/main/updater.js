const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const tls = require('tls');
const crypto = require('crypto');

const conohaHttpsAgent = new https.Agent({
  keepAlive: true,
  checkServerIdentity: (host, cert) => {
    const err = tls.checkServerIdentity(host, cert);
    if (!err) return undefined;
    const h = String(host || '').toLowerCase();
    if (h === 'arayashiki.link' || h.endsWith('.arayashiki.link')) {
      const cn = String((cert && cert.subject && cert.subject.CN) || '').toLowerCase();
      const alt = String((cert && cert.subjectaltname) || '').toLowerCase();
      if (cn === '*.conohawing.com' || alt.includes('*.conohawing.com')) {
        return undefined;
      }
    }
    return err;
  },
});

function getAgentForUrl(parsedUrl) {
  if (!parsedUrl || parsedUrl.protocol !== 'https:') return undefined;
  const h = String(parsedUrl.hostname || '').toLowerCase();
  if (h === 'arayashiki.link' || h.endsWith('.arayashiki.link')) {
    return conohaHttpsAgent;
  }
  return undefined;
}
const { URL } = require('url');
const { app, shell } = require('electron');

const GITHUB_REPO = 'mementomori369/RiftDrop';
const GITHUB_LATEST_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
const AUTO_CHECK_INTERVAL_MS = 60 * 60 * 1000; // 1 hour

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

function pickGithubAsset(assets, platformKey) {
  if (!Array.isArray(assets) || !assets.length) return '';
  const matchers = {
    'mac-arm64': [(n) => /arm64.*\.dmg$/i.test(n), (n) => /mac.*arm64/i.test(n) && /\.dmg$/i.test(n)],
    'mac-x64': [(n) => /x64.*\.dmg$/i.test(n), (n) => /intel.*\.dmg$/i.test(n)],
    'win-x64': [(n) => /setup.*\.exe$/i.test(n), (n) => /win.*x64.*\.exe$/i.test(n), (n) => /\.exe$/i.test(n), (n) => /win.*x64.*\.zip$/i.test(n), (n) => /\.zip$/i.test(n) && !/mac|darwin/i.test(n)],
  };
  const checks = matchers[platformKey] || [];
  for (const fn of checks) {
    const found = assets.find((a) => a && a.name && a.browser_download_url && fn(a.name));
    if (found) return found.browser_download_url;
  }
  return '';
}

class AppUpdater {
  constructor(store, emitFn, hooks = {}) {
    this.store = store;
    this.emit = emitFn;
    this.onDownloadProgress = typeof hooks.onDownloadProgress === 'function'
      ? hooks.onDownloadProgress
      : () => {};
    this.onUpdateAvailable = typeof hooks.onUpdateAvailable === 'function'
      ? hooks.onUpdateAvailable
      : () => {};

    this.currentVersion = app.getVersion();
    this.activeReq = null;
    this.cancelled = false;
    this._startupTimer = null;
    this._periodicTimer = null;
    this._installTicker = null;
    this._installStarted = false;
    this._notifiedVersion = '';

    this.state = {
      status: 'idle', // idle | checking | available | up-to-date | downloading | downloaded | installing | install-launched | error
      source: 'conoha', // conoha | github
      currentVersion: this.currentVersion,
      latestVersion: '',
      releaseDate: '',
      notes: '',
      notesEn: '',
      downloadUrl: '',
      expectedSha256: '',
      downloadedPath: '',
      percent: 0,
      transferredBytes: 0,
      totalBytes: 0,
      speedBps: 0,
      installStep: '', // verifying | launching | unpacking | ready
      installPercent: 0,
      installElapsedSec: 0,
      error: '',
      silent: false,
      lastCheckedAt: 0,
      autoTriggered: false,
    };
  }

  getState() {
    return { ...this.state };
  }

  startAutoSchedule() {
    this.stopAutoSchedule();
    if (!this.store.getSettings().autoCheckUpdate) return;

    this._startupTimer = setTimeout(() => {
      if (this.store.getSettings().autoCheckUpdate) {
        this.checkForUpdates({ silent: true, autoTriggered: true });
      }
    }, 3000);

    this._periodicTimer = setInterval(() => {
      if (this.store.getSettings().autoCheckUpdate) {
        this.checkForUpdates({ silent: true, autoTriggered: true });
      }
    }, AUTO_CHECK_INTERVAL_MS);
  }

  stopAutoSchedule() {
    if (this._startupTimer) {
      clearTimeout(this._startupTimer);
      this._startupTimer = null;
    }
    if (this._periodicTimer) {
      clearInterval(this._periodicTimer);
      this._periodicTimer = null;
    }
  }

  syncSchedule() {
    if (this.store.getSettings().autoCheckUpdate) {
      if (!this._periodicTimer) {
        this._periodicTimer = setInterval(() => {
          if (this.store.getSettings().autoCheckUpdate) {
            this.checkForUpdates({ silent: true, autoTriggered: true });
          }
        }, AUTO_CHECK_INTERVAL_MS);
      }
    } else {
      this.stopAutoSchedule();
    }
  }

  _updateState(partial) {
    this.state = { ...this.state, ...partial, currentVersion: this.currentVersion };
    this.emit('updater:status', this.getState());
  }

  _getConohaCandidateUrls() {
    const raw = (this.store.getSettings().updateServerUrl || '').trim();
    if (!raw || !/^https?:\/\//i.test(raw)) return [];
    if (raw.toLowerCase().endsWith('.json') || raw.includes('?')) {
      return [raw];
    }
    const base = raw.replace(/\/+$/, '');
    return [`${base}/latest.json`, `${base}/version.json`];
  }

  _fetchJson(urlStr, extraHeaders = {}, redirectCount = 0) {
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
      const isGithubApi = parsed.hostname === 'api.github.com';
      const sep = parsed.search ? '&' : '?';
      const finalUrl = isGithubApi ? urlStr : `${urlStr}${sep}_t=${Date.now()}`;

      const req = lib.get(
        finalUrl,
        {
          agent: getAgentForUrl(parsed),
          headers: {
            'User-Agent': `RiftDrop/${this.currentVersion}`,
            'Cache-Control': 'no-cache',
            Accept: isGithubApi ? 'application/vnd.github+json' : 'application/json',
            ...extraHeaders,
          },
          timeout: 15000,
        },
        (res) => {
          if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            res.resume();
            const nextUrl = new URL(res.headers.location, urlStr).toString();
            return resolve(this._fetchJson(nextUrl, extraHeaders, redirectCount + 1));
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

  async _checkConoha() {
    const candidates = this._getConohaCandidateUrls();
    if (!candidates.length) {
      throw new Error('NO_SERVER_URL');
    }

    let manifest = null;
    let usedUrl = candidates[0];
    let lastErr = null;

    for (const url of candidates) {
      try {
        manifest = await this._fetchJson(url);
        usedUrl = url;
        break;
      } catch (err) {
        lastErr = err;
      }
    }

    if (!manifest) {
      throw lastErr || new Error('CHECK_FAILED');
    }

    const latestVersion = String(manifest.version || '').trim().replace(/^v/i, '');
    if (!latestVersion) {
      throw new Error('INVALID_MANIFEST_VERSION');
    }

    const platformKey = getPlatformKey();
    const downloads = manifest.downloads || {};
    const rawDl = downloads[platformKey] || manifest.url || '';
    const downloadUrl = resolveDownloadUrl(usedUrl, rawDl);
    const shaMap = manifest.sha256 && typeof manifest.sha256 === 'object' ? manifest.sha256 : {};
    const expectedSha256 = String(shaMap[platformKey] || '').trim().toLowerCase();

    return {
      source: 'conoha',
      latestVersion,
      releaseDate: String(manifest.releaseDate || ''),
      notes: String(manifest.notes || ''),
      notesEn: String(manifest.notesEn || manifest.notes || ''),
      downloadUrl,
      expectedSha256,
    };
  }

  async _checkGithub() {
    const rel = await this._fetchJson(GITHUB_LATEST_API);
    const latestVersion = String(rel.tag_name || rel.name || '').trim().replace(/^v/i, '');
    if (!latestVersion) {
      throw new Error('INVALID_MANIFEST_VERSION');
    }

    const platformKey = getPlatformKey();
    const downloadUrl = pickGithubAsset(rel.assets, platformKey);
    const releaseDate = rel.published_at ? String(rel.published_at).slice(0, 10) : '';
    const body = String(rel.body || '').trim();
    const summaryLine = body ? body.split('\n')[0].replace(/^#+\s*/, '').slice(0, 160) : '';

    return {
      source: 'github',
      latestVersion,
      releaseDate,
      notes: summaryLine || `RiftDrop v${latestVersion} (GitHub Releases)`,
      notesEn: summaryLine || `RiftDrop v${latestVersion} (GitHub Releases)`,
      downloadUrl,
      expectedSha256: '',
    };
  }

  async checkForUpdates({ silent = false, autoTriggered = false } = {}) {
    if (this.state.status === 'checking' || this.state.status === 'downloading') {
      return this.getState();
    }

    const settings = this.store.getSettings();
    const mode = settings.updateSource || 'conoha-first'; // conoha-first | conoha | github

    this._updateState({
      status: 'checking',
      source: mode === 'github' ? 'github' : 'conoha',
      error: '',
      percent: 0,
      transferredBytes: 0,
      totalBytes: 0,
      speedBps: 0,
      silent,
      autoTriggered,
    });

    try {
      let info = null;
      if (mode === 'github') {
        info = await this._checkGithub();
      } else if (mode === 'conoha') {
        info = await this._checkConoha();
      } else {
        // conoha-first: try ConoHa first; fallback to GitHub Releases only if ConoHa fails
        try {
          info = await this._checkConoha();
        } catch (conohaErr) {
          console.warn('[Updater] ConoHa check failed, falling back to GitHub:', conohaErr.message);
          info = await this._checkGithub();
        }
      }

      const now = Date.now();
      const hasNewer = isNewerVersion(info.latestVersion, this.currentVersion);

      if (hasNewer) {
        const skipped = String(settings.skippedUpdateVersion || '').trim();
        const isSkipped = Boolean(autoTriggered && skipped && skipped === info.latestVersion);

        this._updateState({
          status: 'available',
          source: info.source,
          latestVersion: info.latestVersion,
          releaseDate: info.releaseDate,
          notes: info.notes,
          notesEn: info.notesEn,
          downloadUrl: info.downloadUrl,
          expectedSha256: info.expectedSha256,
          downloadedPath: '',
          percent: 0,
          error: '',
          silent: isSkipped ? true : silent,
          autoTriggered,
          lastCheckedAt: now,
        });

        if (!isSkipped && this._notifiedVersion !== info.latestVersion) {
          this._notifiedVersion = info.latestVersion;
          this.onUpdateAvailable(this.getState());
        }
      } else {
        this._updateState({
          status: 'up-to-date',
          source: info.source,
          latestVersion: info.latestVersion,
          releaseDate: info.releaseDate,
          notes: info.notes,
          notesEn: info.notesEn,
          downloadUrl: info.downloadUrl,
          expectedSha256: '',
          percent: 100,
          error: '',
          silent,
          autoTriggered,
          lastCheckedAt: now,
        });
      }
    } catch (err) {
      this._updateState({
        status: 'error',
        error: err && err.message ? err.message : 'CHECK_FAILED',
        percent: 0,
        silent,
        autoTriggered,
        lastCheckedAt: Date.now(),
      });
    }

    return this.getState();
  }

  async _verifySha256(filePath, expectedHex) {
    if (!expectedHex) return true;
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(filePath);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', () => {
        const actual = hash.digest('hex').toLowerCase();
        resolve(actual === expectedHex.toLowerCase());
      });
      stream.on('error', reject);
    });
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
    const defaultExt = process.platform === 'darwin' ? '.dmg' : '.exe';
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

      if (this.state.expectedSha256) {
        const okHash = await this._verifySha256(partPath, this.state.expectedSha256);
        if (!okHash) {
          throw new Error('CHECKSUM_MISMATCH');
        }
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
          agent: getAgentForUrl(parsed),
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

  hasStartedInstall() {
    return Boolean(
      this._installStarted ||
      this.state.status === 'installing' ||
      this.state.status === 'install-launched'
    );
  }

  stopInstallTicker() {
    if (this._installTicker) {
      clearInterval(this._installTicker);
      this._installTicker = null;
    }
  }

  showUpdateFolder() {
    const filePath = this.state.downloadedPath;
    if (filePath && fs.existsSync(filePath)) {
      shell.showItemInFolder(filePath);
      return { ok: true, path: filePath };
    }
    const dlDir = app.getPath('downloads');
    if (fs.existsSync(dlDir)) {
      shell.openPath(dlDir);
      return { ok: true, path: dlDir };
    }
    return { ok: false, error: 'FILE_NOT_FOUND' };
  }

  async openDownloadedUpdate() {
    if (this.state.status === 'installing') {
      return { ok: true, inProgress: true, path: this.state.downloadedPath };
    }

    const filePath = this.state.downloadedPath;
    if (!filePath || !fs.existsSync(filePath)) {
      this._updateState({
        status: 'error',
        error: 'FILE_NOT_FOUND',
        installStep: '',
        installPercent: 0,
        silent: false,
      });
      return { ok: false, error: 'FILE_NOT_FOUND' };
    }

    this.stopInstallTicker();
    this._installStarted = true;
    const isWinExe = process.platform === 'win32' && filePath.toLowerCase().endsWith('.exe');
    const isMacDmg = process.platform === 'darwin';
    const startTime = Date.now();

    // Step 1: Immediate feedback — verifying installer file
    this._updateState({
      status: 'installing',
      installStep: 'verifying',
      installPercent: 18,
      installElapsedSec: 0,
      error: '',
      silent: false,
    });
    this.onDownloadProgress(0.18);

    try {
      const stat = fs.statSync(filePath);
      if (!stat.isFile() || stat.size <= 0) {
        throw new Error('EMPTY_INSTALLER_FILE');
      }
    } catch (err) {
      this._installStarted = false;
      this.onDownloadProgress(-1);
      this._updateState({
        status: 'error',
        error: err && err.message ? err.message : 'FILE_NOT_FOUND',
        installStep: '',
        installPercent: 0,
      });
      return { ok: false, error: err && err.message ? err.message : 'FILE_NOT_FOUND' };
    }

    await new Promise((r) => setTimeout(r, 260));

    // Step 2: Launching installer via OS shell
    this._updateState({
      status: 'installing',
      installStep: 'launching',
      installPercent: 38,
      installElapsedSec: 0,
    });
    this.onDownloadProgress(0.38);

    let openError = '';
    if (isMacDmg || isWinExe) {
      // Animate smooth progress while OS executes ShellExecute / Defender scan
      this._installTicker = setInterval(() => {
        const elapsedMs = Date.now() - startTime;
        const elapsedSec = Math.max(0, Math.floor(elapsedMs / 1000));
        const curPct = this.state.installPercent || 38;
        const nextPct = Math.min(82, curPct + 3);
        this.onDownloadProgress(Math.min(0.85, nextPct / 100));
        this._updateState({
          status: 'installing',
          installStep: this.state.installStep || 'launching',
          installPercent: nextPct,
          installElapsedSec: elapsedSec,
        });
      }, 450);

      try {
        openError = await shell.openPath(filePath);
      } catch (err) {
        openError = err && err.message ? err.message : 'LAUNCH_FAILED';
      }
    } else {
      shell.showItemInFolder(filePath);
    }

    if (openError) {
      this.stopInstallTicker();
      this._installStarted = false;
      this.onDownloadProgress(-1);
      this._updateState({
        status: 'error',
        error: openError,
        installStep: '',
        installPercent: 0,
      });
      return { ok: false, error: openError };
    }

    // Step 3: On Windows .exe, SmartScreen / NSIS self-extraction often continues for several seconds after ShellExecute returns
    if (isWinExe) {
      this.stopInstallTicker();
      const unpackStart = Date.now();
      const unpackWarmupMs = 7000;
      const startPct = Math.max(55, this.state.installPercent || 55);

      this._updateState({
        status: 'installing',
        installStep: 'unpacking',
        installPercent: startPct,
        installElapsedSec: Math.max(1, Math.floor((Date.now() - startTime) / 1000)),
      });
      this.onDownloadProgress(startPct / 100);

      this._installTicker = setInterval(() => {
        const now = Date.now();
        const elapsedSec = Math.max(1, Math.floor((now - startTime) / 1000));
        const ratio = Math.min(1, (now - unpackStart) / unpackWarmupMs);
        if (ratio >= 1) {
          this.stopInstallTicker();
          this.onDownloadProgress(-1);
          this._updateState({
            status: 'install-launched',
            installStep: 'ready',
            installPercent: 100,
            installElapsedSec: elapsedSec,
          });
        } else {
          const pct = Math.min(97, Math.round(startPct + ratio * (97 - startPct)));
          this.onDownloadProgress(pct / 100);
          this._updateState({
            status: 'installing',
            installStep: 'unpacking',
            installPercent: pct,
            installElapsedSec: elapsedSec,
          });
        }
      }, 350);
    } else {
      this.stopInstallTicker();
      await new Promise((r) => setTimeout(r, 600));
      this.onDownloadProgress(-1);
      this._updateState({
        status: 'install-launched',
        installStep: 'ready',
        installPercent: 100,
        installElapsedSec: Math.max(1, Math.floor((Date.now() - startTime) / 1000)),
      });
    }

    return { ok: true, path: filePath };
  }
}

module.exports = AppUpdater;
