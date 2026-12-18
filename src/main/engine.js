const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const https = require('https');
const { spawn } = require('child_process');
const { app } = require('electron');

const IS_WIN = process.platform === 'win32';
const IS_MAC = process.platform === 'darwin';

const utf8FatalDecoder = new TextDecoder('utf-8', { fatal: true });
let sjisDecoder = null;
try { sjisDecoder = new TextDecoder('shift_jis'); } catch (_) {}

function decodeBuffer(buf) {
  if (!buf || !buf.length) return '';
  try {
    return utf8FatalDecoder.decode(buf);
  } catch (_) {
    if (sjisDecoder) {
      try { return sjisDecoder.decode(buf); } catch (_) {}
    }
    return buf.toString('utf-8');
  }
}

function extractZipPureNode(zipPath, targetDir) {
  const buf = fs.readFileSync(zipPath);
  const minEocd = Math.max(0, buf.length - 65557);
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= minEocd; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Invalid ZIP archive (EOCD not found)');
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const resolvedTarget = path.resolve(targetDir);
  fs.mkdirSync(resolvedTarget, { recursive: true });

  let pos = cdOffset;
  for (let n = 0; n < totalEntries; n++) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) {
      throw new Error('Invalid ZIP central directory entry');
    }
    const method = buf.readUInt16LE(pos + 10);
    const compSize = buf.readUInt32LE(pos + 20);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localOffset = buf.readUInt32LE(pos + 42);
    const entryName = buf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    pos += 46 + nameLen + extraLen + commentLen;

    const destPath = path.resolve(resolvedTarget, entryName);
    if (destPath !== resolvedTarget && !destPath.startsWith(resolvedTarget + path.sep)) {
      continue;
    }
    if (entryName.endsWith('/') || entryName.endsWith('\\')) {
      fs.mkdirSync(destPath, { recursive: true });
      continue;
    }

    if (buf.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new Error('Invalid ZIP local file header');
    }
    const lhNameLen = buf.readUInt16LE(localOffset + 26);
    const lhExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lhNameLen + lhExtraLen;
    const compData = buf.subarray(dataStart, dataStart + compSize);

    let outData;
    if (method === 0) {
      outData = compData;
    } else if (method === 8) {
      outData = zlib.inflateRawSync(compData);
    } else {
      throw new Error(`Unsupported ZIP compression method: ${method}`);
    }

    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, outData);
  }
}

function fixAsarPath(p) {
  if (!p) return null;
  if (p.includes('app.asar') && !p.includes('app.asar.unpacked')) {
    return p.replace('app.asar', 'app.asar.unpacked');
  }
  return p;
}

function resolveFfmpegSourcePath() {
  try {
    const fp = fixAsarPath(require('ffmpeg-static'));
    if (fp && fs.existsSync(fp)) return fp;
  } catch (err) {
    console.error('[Engine] ffmpeg-static resolution error:', err);
  }
  return null;
}

function resolveFfprobeSourcePath() {
  try {
    const mod = require('ffprobe-static');
    const fp = fixAsarPath(mod && mod.path);
    if (fp && fs.existsSync(fp)) return fp;
  } catch (err) {
    console.error('[Engine] ffprobe-static resolution error:', err);
  }
  return null;
}

class EngineManager {
  constructor(store) {
    this.store = store;
    this.binDir = path.join(app.getPath('userData'), 'bin');
    this.ffmpegDir = path.join(this.binDir, 'ffmpeg');
    this.ytdlpPath = path.join(this.binDir, IS_WIN ? 'yt-dlp.exe' : 'yt-dlp');
    this.denoPath = path.join(this.binDir, IS_WIN ? 'deno.exe' : 'deno');
    this.versionCachePath = path.join(this.binDir, 'versions.json');
    this._updating = false;

    this.ffmpegReady = false;
    this.ffprobeReady = false;
    this._prepareFfmpegSuite();
  }

  _ensureDir(dirPath) {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  }

  _readVersionCache() {
    try {
      if (fs.existsSync(this.versionCachePath)) {
        return JSON.parse(fs.readFileSync(this.versionCachePath, 'utf-8'));
      }
    } catch (_) {}
    return {};
  }

  _writeVersionCache(cache) {
    try {
      this._ensureDir(this.binDir);
      fs.writeFileSync(this.versionCachePath, JSON.stringify(cache, null, 2), 'utf-8');
    } catch (_) {}
  }

  _getFileSignature(fp) {
    try {
      const st = fs.statSync(fp);
      return `${st.size}:${Math.floor(st.mtimeMs)}`;
    } catch (_) {
      return '';
    }
  }

  _prepareFfmpegSuite() {
    this._ensureDir(this.ffmpegDir);

    const ffmpegSrc = resolveFfmpegSourcePath();
    const ffprobeSrc = resolveFfprobeSourcePath();

    const linkOrCopy = (src, destName) => {
      if (!src || !fs.existsSync(src)) return false;
      const dest = path.join(this.ffmpegDir, destName);
      try {
        const srcStat = fs.statSync(src);
        let needsUpdate = true;
        if (fs.existsSync(dest)) {
          try {
            if (fs.statSync(dest).size === srcStat.size) {
              needsUpdate = false;
            }
          } catch (_) {}
        }
        if (needsUpdate) {
          try { fs.unlinkSync(dest); } catch (_) {}
          if (!IS_WIN) {
            try {
              fs.symlinkSync(src, dest);
            } catch (_) {
              fs.copyFileSync(src, dest);
              fs.chmodSync(dest, 0o755);
            }
          } else {
            fs.copyFileSync(src, dest);
          }
        }
        return fs.existsSync(dest);
      } catch (err) {
        console.error('[Engine] Failed to stage binary:', destName, err);
        return false;
      }
    };

    this.ffmpegReady = linkOrCopy(ffmpegSrc, IS_WIN ? 'ffmpeg.exe' : 'ffmpeg');
    this.ffprobeReady = linkOrCopy(ffprobeSrc, IS_WIN ? 'ffprobe.exe' : 'ffprobe');
  }

  getYtdlpUrl(channel = 'nightly') {
    const repo = channel === 'stable' ? 'yt-dlp/yt-dlp' : 'yt-dlp/yt-dlp-nightly-builds';
    const asset = IS_WIN ? 'yt-dlp.exe' : 'yt-dlp_macos';
    return `https://github.com/${repo}/releases/latest/download/${asset}`;
  }

  getDenoUrl() {
    let asset = 'deno-x86_64-pc-windows-msvc.zip';
    if (IS_MAC) {
      asset = process.arch === 'arm64'
        ? 'deno-aarch64-apple-darwin.zip'
        : 'deno-x86_64-apple-darwin.zip';
    } else if (IS_WIN) {
      asset = process.arch === 'arm64'
        ? 'deno-aarch64-pc-windows-msvc.zip'
        : 'deno-x86_64-pc-windows-msvc.zip';
    } else {
      asset = process.arch === 'arm64'
        ? 'deno-aarch64-unknown-linux-gnu.zip'
        : 'deno-x86_64-unknown-linux-gnu.zip';
    }
    return `https://github.com/denoland/deno/releases/latest/download/${asset}`;
  }

  isReady() {
    return fs.existsSync(this.ytdlpPath);
  }

  hasDeno() {
    return fs.existsSync(this.denoPath);
  }

  async getStatus(forceProbe = false) {
    const ytdlpInstalled = this.isReady();
    const denoInstalled = this.hasDeno();
    const ffmpegInstalled = this.ffmpegReady && this.ffprobeReady;

    const cache = this._readVersionCache();
    let cacheDirty = false;
    let ytdlpVersion = null;
    let denoVersion = null;

    if (ytdlpInstalled) {
      const sig = this._getFileSignature(this.ytdlpPath);
      if (!forceProbe && cache.ytdlp && cache.ytdlp.sig === sig && cache.ytdlp.version) {
        ytdlpVersion = cache.ytdlp.version;
      } else if (forceProbe || !IS_WIN) {
        ytdlpVersion = await this._runVersion(this.ytdlpPath, ['--version']);
        if (ytdlpVersion) {
          cache.ytdlp = { sig, version: ytdlpVersion };
          cacheDirty = true;
        }
      } else {
        // On Windows, avoid spawning PyInstaller yt-dlp.exe during startup just for version text
        ytdlpVersion = (cache.ytdlp && cache.ytdlp.version) || 'Ready';
      }
    }

    if (denoInstalled) {
      const sig = this._getFileSignature(this.denoPath);
      if (!forceProbe && cache.deno && cache.deno.sig === sig && cache.deno.version) {
        denoVersion = cache.deno.version;
      } else if (forceProbe || !IS_WIN) {
        const raw = await this._runVersion(this.denoPath, ['--version']);
        denoVersion = raw ? raw.split(/\r?\n/)[0].replace(/^deno\s+/i, '').trim() : null;
        if (denoVersion) {
          cache.deno = { sig, version: denoVersion };
          cacheDirty = true;
        }
      } else {
        denoVersion = (cache.deno && cache.deno.version) || 'Ready';
      }
    }

    if (cacheDirty) this._writeVersionCache(cache);

    return {
      ready: ytdlpInstalled,
      ytdlpInstalled,
      ytdlpVersion,
      denoInstalled,
      denoVersion,
      ffmpegInstalled,
      updating: this._updating,
    };
  }

  _runVersion(binPath, args) {
    return new Promise((resolve) => {
      let settled = false;
      const chunks = [];
      const done = (val) => {
        if (settled) return;
        settled = true;
        resolve(val);
      };
      try {
        const child = spawn(binPath, args, {
          windowsHide: true,
          shell: false,
          detached: false,
          stdio: ['ignore', 'pipe', 'pipe'],
          env: this.getSpawnEnv(),
        });
        const timer = setTimeout(() => {
          try { child.kill(); } catch (_) {}
          done(null);
        }, 12000);

        child.stdout.on('data', (c) => chunks.push(c));
        child.on('error', () => { clearTimeout(timer); done(null); });
        child.on('close', (code) => {
          clearTimeout(timer);
          if (code !== 0) return done(null);
          const out = decodeBuffer(Buffer.concat(chunks)).trim();
          done(out || null);
        });
      } catch (_) {
        done(null);
      }
    });
  }

  _downloadFile(url, destPath, onProgress, redirectsLeft = 10) {
    return new Promise((resolve, reject) => {
      if (redirectsLeft <= 0) {
        return reject(new Error('リダイレクト回数が上限を超えました'));
      }

      const req = https.get(
        url,
        {
          headers: {
            'User-Agent': 'RiftDrop/1.5.2',
            Accept: 'application/octet-stream, */*',
          },
        },
        (res) => {
          if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            res.resume();
            return this._downloadFile(
              res.headers.location,
              destPath,
              onProgress,
              redirectsLeft - 1
            ).then(resolve, reject);
          }

          if (res.statusCode !== 200) {
            res.resume();
            return reject(new Error(`ダウンロード失敗 (HTTP ${res.statusCode})`));
          }

          const total = parseInt(res.headers['content-length'] || '0', 10);
          let received = 0;
          const tmpPath = `${destPath}.tmp`;
          const file = fs.createWriteStream(tmpPath);

          res.on('data', (chunk) => {
            received += chunk.length;
            if (onProgress && total > 0) {
              onProgress(Math.min(100, Math.round((received / total) * 100)));
            }
          });

          res.pipe(file);

          file.on('finish', () => {
            file.close(() => {
              try {
                if (fs.existsSync(destPath)) {
                  fs.unlinkSync(destPath);
                }
                fs.renameSync(tmpPath, destPath);
                resolve(destPath);
              } catch (e) {
                reject(e);
              }
            });
          });

          file.on('error', (err) => {
            try { fs.unlinkSync(tmpPath); } catch (_) {}
            reject(err);
          });
        }
      );

      req.on('error', (err) => reject(err));
      req.setTimeout(60000, () => {
        req.destroy(new Error('ダウンロードがタイムアウトしました'));
      });
    });
  }

  async _extractZip(zipPath, targetDir) {
    extractZipPureNode(zipPath, targetDir);
  }

  async ensureOrUpdate(options = {}, onProgress = () => {}) {
    if (this._updating) {
      return { ok: false, message: '既に更新処理を実行中です' };
    }
    this._updating = true;
    this._ensureDir(this.binDir);

    const force = Boolean(options.force);
    const channel = options.channel || this.store.getSettings().ytdlpChannel || 'nightly';

    try {
      if (force || !this.isReady()) {
        onProgress({ stage: 'yt-dlp', percent: 0, text: `yt-dlp (${channel}) を取得中...` });
        await this._downloadFile(
          this.getYtdlpUrl(channel),
          this.ytdlpPath,
          (pct) => onProgress({ stage: 'yt-dlp', percent: pct, text: `yt-dlp (${channel}) をダウンロード中... ${pct}%` })
        );
        if (!IS_WIN) {
          fs.chmodSync(this.ytdlpPath, 0o755);
        }
      }

      if (force || !this.hasDeno()) {
        const zipPath = path.join(this.binDir, 'deno.zip');
        onProgress({ stage: 'deno', percent: 0, text: 'Deno JSランタイムを取得中...' });
        await this._downloadFile(
          this.getDenoUrl(),
          zipPath,
          (pct) => onProgress({ stage: 'deno', percent: pct, text: `Deno ランタイムをダウンロード中... ${pct}%` })
        );
        onProgress({ stage: 'deno', percent: 100, text: 'Deno を展開中...' });
        await this._extractZip(zipPath, this.binDir);
        try { fs.unlinkSync(zipPath); } catch (_) {}
        if (!IS_WIN && fs.existsSync(this.denoPath)) {
          fs.chmodSync(this.denoPath, 0o755);
        }
      }

      this._prepareFfmpegSuite();
      const cache = this._readVersionCache();
      if (this.isReady()) {
        cache.ytdlp = { sig: this._getFileSignature(this.ytdlpPath), version: `${channel} (OK)` };
      }
      if (this.hasDeno()) {
        cache.deno = { sig: this._getFileSignature(this.denoPath), version: 'Installed' };
      }
      this._writeVersionCache(cache);

      const status = await this.getStatus(false);
      onProgress({ stage: 'done', percent: 100, text: 'エンジン準備完了' });
      return { ok: true, status };
    } catch (err) {
      console.error('[Engine] Update failed:', err);
      onProgress({ stage: 'error', percent: 0, text: `エラー: ${err.message}` });
      return { ok: false, error: err.message, status: await this.getStatus(false) };
    } finally {
      this._updating = false;
    }
  }

  getCommonArgs() {
    const args = ['--encoding', 'utf-8', '--no-color'];
    if (IS_WIN) {
      args.push('--windows-filenames');
    }
    if (this.ffmpegReady) {
      args.push('--ffmpeg-location', this.ffmpegDir);
    }
    if (this.hasDeno()) {
      args.push('--js-runtimes', `deno:${this.denoPath}`);
      args.push('--remote-components', 'ejs:github');
    }
    return args;
  }

  getSpawnEnv() {
    const env = { ...process.env };
    delete env.ELECTRON_ENABLE_LOGGING;
    delete env.ELECTRON_RUN_AS_NODE;
    env.PYTHONIOENCODING = 'utf-8';
    env.PYTHONUTF8 = '1';
    env.NO_COLOR = '1';
    env.TERM = 'dumb';
    env.LANG = 'C.UTF-8';
    return env;
  }
}

module.exports = EngineManager;
