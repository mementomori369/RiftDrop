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

function isValidExecutable(filePath, minBytes = 100000) {
  try {
    if (!filePath || !fs.existsSync(filePath)) return false;
    const st = fs.statSync(filePath);
    if (!st.isFile() || st.size < minBytes) return false;
    if (IS_WIN) {
      const fd = fs.openSync(filePath, 'r');
      const hdr = Buffer.alloc(2);
      fs.readSync(fd, hdr, 0, 2, 0);
      fs.closeSync(fd);
      if (hdr[0] !== 0x4d || hdr[1] !== 0x5a) return false;
    }
    return true;
  } catch (_) {
    return false;
  }
}

function isMacX86OnlyMachO(filePath) {
  if (!IS_MAC || process.arch !== 'arm64') return false;
  try {
    if (!filePath || !fs.existsSync(filePath)) return false;
    const fd = fs.openSync(filePath, 'r');
    const hdr = Buffer.alloc(8);
    const bytesRead = fs.readSync(fd, hdr, 0, 8, 0);
    fs.closeSync(fd);
    if (bytesRead < 8) return false;
    const magicLE = hdr.readUInt32LE(0);
    // Thin 64-bit Mach-O little-endian: 0xfeedfacf, CPU_TYPE_X86_64 = 0x01000007
    if (magicLE === 0xfeedfacf) {
      const cpuType = hdr.readUInt32LE(4);
      return cpuType === 0x01000007;
    }
    return false;
  } catch (_) {
    return false;
  }
}

function findFileRecursive(dir, targetLowerName, maxDepth = 3) {
  if (!dir || !fs.existsSync(dir) || maxDepth < 0) return null;
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return null; }
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isFile() && ent.name.toLowerCase() === targetLowerName) {
      return full;
    }
  }
  for (const ent of entries) {
    if (ent.isDirectory()) {
      const hit = findFileRecursive(path.join(dir, ent.name), targetLowerName, maxDepth - 1);
      if (hit) return hit;
    }
  }
  return null;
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
    if (pos + 46 > buf.length || buf.readUInt32LE(pos) !== 0x02014b50) {
      throw new Error('Invalid ZIP central directory entry');
    }
    const method = buf.readUInt16LE(pos + 10);
    let compSize = buf.readUInt32LE(pos + 20);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    let localOffset = buf.readUInt32LE(pos + 42);
    const entryName = buf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');

    if (compSize === 0xffffffff || localOffset === 0xffffffff) {
      const extraBuf = buf.subarray(pos + 46 + nameLen, pos + 46 + nameLen + extraLen);
      let ep = 0;
      while (ep + 4 <= extraBuf.length) {
        const hdrId = extraBuf.readUInt16LE(ep);
        const hdrLen = extraBuf.readUInt16LE(ep + 2);
        if (hdrId === 0x0001) {
          let zp = ep + 4;
          const uncompSize32 = buf.readUInt32LE(pos + 24);
          if (uncompSize32 === 0xffffffff) zp += 8;
          if (compSize === 0xffffffff && zp + 8 <= ep + 4 + hdrLen) {
            compSize = Number(extraBuf.readBigUInt64LE(zp));
            zp += 8;
          }
          if (localOffset === 0xffffffff && zp + 8 <= ep + 4 + hdrLen) {
            localOffset = Number(extraBuf.readBigUInt64LE(zp));
          }
          break;
        }
        ep += 4 + hdrLen;
      }
    }

    pos += 46 + nameLen + extraLen + commentLen;

    const destPath = path.resolve(resolvedTarget, entryName);
    if (destPath !== resolvedTarget && !destPath.startsWith(resolvedTarget + path.sep)) {
      continue;
    }
    if (entryName.endsWith('/') || entryName.endsWith('\\')) {
      fs.mkdirSync(destPath, { recursive: true });
      continue;
    }

    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== 0x04034b50) {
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
    this.ytdlpOnedir = path.join(this.binDir, 'yt-dlp-win');
    this.ffmpegDir = path.join(this.binDir, 'ffmpeg');
    this.ytdlpStandalonePath = path.join(this.binDir, IS_WIN ? 'yt-dlp.exe' : 'yt-dlp');
    this.ytdlpPath = this._resolveActiveYtdlpPath();
    this.denoPath = path.join(this.binDir, IS_WIN ? 'deno.exe' : 'deno');
    this.versionCachePath = path.join(this.binDir, 'versions.json');
    this._updating = false;
    this._updatePromise = null;

    this.ffmpegReady = false;
    this.ffprobeReady = false;
    this._prepareFfmpegSuite();
  }

  _resolveActiveYtdlpPath() {
    if (IS_WIN) {
      const onedirExe = findFileRecursive(this.ytdlpOnedir, 'yt-dlp.exe', 2);
      if (onedirExe && isValidExecutable(onedirExe)) {
        return onedirExe;
      }
    }
    return this.ytdlpStandalonePath;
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
            const destStat = fs.statSync(dest);
            if (
              destStat.size === srcStat.size &&
              isValidExecutable(dest, 100000) &&
              !isMacX86OnlyMachO(dest)
            ) {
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
        return isValidExecutable(dest, 100000);
      } catch (err) {
        console.error('[Engine] Failed to stage binary:', destName, err);
        return false;
      }
    };

    this.ffmpegReady = linkOrCopy(ffmpegSrc, IS_WIN ? 'ffmpeg.exe' : 'ffmpeg');
    this.ffprobeReady = linkOrCopy(ffprobeSrc, IS_WIN ? 'ffprobe.exe' : 'ffprobe');
  }

  getYtdlpUrl(channel = 'nightly', preferZip = false) {
    const repo = channel === 'stable' ? 'yt-dlp/yt-dlp' : 'yt-dlp/yt-dlp-nightly-builds';
    if (IS_WIN) {
      const asset = preferZip ? 'yt-dlp_win.zip' : 'yt-dlp.exe';
      return `https://github.com/${repo}/releases/latest/download/${asset}`;
    }
    return `https://github.com/${repo}/releases/latest/download/yt-dlp_macos`;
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

  hasOnedirWinYtdlp() {
    if (!IS_WIN) return true;
    const exe = findFileRecursive(this.ytdlpOnedir, 'yt-dlp.exe', 2);
    return Boolean(exe && isValidExecutable(exe, 100000));
  }

  isReady() {
    this.ytdlpPath = this._resolveActiveYtdlpPath();
    return isValidExecutable(this.ytdlpPath, 100000);
  }

  hasDeno() {
    if (!isValidExecutable(this.denoPath, 100000)) return false;
    // Prevent macOS 27/28 Rosetta deprecation alert if an x86_64 deno is left on an Apple Silicon Mac
    if (isMacX86OnlyMachO(this.denoPath)) return false;
    return true;
  }

  needsSetup() {
    if (!this.isReady() || !this.hasDeno()) return true;
    if (IS_WIN && !this.hasOnedirWinYtdlp()) return true;
    return false;
  }

  async waitUntilReady() {
    if (this._updatePromise) {
      try {
        await this._updatePromise;
      } catch (_) {}
    }
    return this.isReady();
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
      } else if (forceProbe || !IS_WIN || this.hasOnedirWinYtdlp()) {
        ytdlpVersion = await this._runVersion(this.ytdlpPath, ['--version']);
        if (ytdlpVersion) {
          cache.ytdlp = { sig, version: ytdlpVersion };
          cacheDirty = true;
        } else {
          ytdlpVersion = (cache.ytdlp && cache.ytdlp.version) || 'Ready';
        }
      } else {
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
        } else {
          denoVersion = (cache.deno && cache.deno.version) || 'Ready';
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
      ytdlpMode: IS_WIN ? (this.hasOnedirWinYtdlp() ? 'onedir' : 'onefile') : 'macos',
      denoInstalled,
      denoVersion,
      ffmpegInstalled,
      updating: this._updating,
    };
  }

  async runDiagnostics() {
    const dlDir = this.store.getSettings().downloadDir;
    let canWriteDir = false;
    try {
      this._ensureDir(dlDir);
      const probeFile = path.join(dlDir, `.riftdrop-write-test-${Date.now()}.tmp`);
      fs.writeFileSync(probeFile, 'ok', 'utf-8');
      fs.unlinkSync(probeFile);
      canWriteDir = true;
    } catch (_) {}

    const report = {
      timestamp: new Date().toISOString(),
      platform: process.platform,
      arch: process.arch,
      userData: app.getPath('userData'),
      downloadDir: dlDir,
      canWriteDir,
      ytdlpPath: this.ytdlpPath,
      ytdlpExists: this.isReady(),
      ytdlpOnedir: this.hasOnedirWinYtdlp(),
      denoPath: this.denoPath,
      denoExists: this.hasDeno(),
      ffmpegDir: this.ffmpegDir,
      ffmpegReady: this.ffmpegReady,
      ffprobeReady: this.ffprobeReady,
      ytdlpVersion: null,
      denoVersion: null,
      ffmpegVersion: null,
      ok: false,
    };

    if (report.ytdlpExists) {
      report.ytdlpVersion = await this._runVersion(this.ytdlpPath, ['--version']);
    }
    if (report.denoExists) {
      const raw = await this._runVersion(this.denoPath, ['--version']);
      report.denoVersion = raw ? raw.split(/\r?\n/)[0].trim() : null;
    }
    const ffBin = path.join(this.ffmpegDir, IS_WIN ? 'ffmpeg.exe' : 'ffmpeg');
    if (fs.existsSync(ffBin)) {
      const raw = await this._runVersion(ffBin, ['-version']);
      report.ffmpegVersion = raw ? raw.split(/\r?\n/)[0].trim() : null;
    }

    report.ok = Boolean(report.ytdlpVersion && report.ffmpegVersion && report.canWriteDir);
    try {
      fs.writeFileSync(
        path.join(this.store.userDataDir, 'last-diagnostics.json'),
        JSON.stringify(report, null, 2),
        'utf-8'
      );
    } catch (_) {}
    return report;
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
            'User-Agent': 'RiftDrop/1.5.4',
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
      req.setTimeout(90000, () => {
        req.destroy(new Error('ダウンロードがタイムアウトしました'));
      });
    });
  }

  async _extractZip(zipPath, targetDir) {
    extractZipPureNode(zipPath, targetDir);
  }

  async _installYtdlp(channel, onProgress) {
    if (IS_WIN) {
      const zipPath = path.join(this.binDir, 'yt-dlp_win.zip');
      const stagingDir = path.join(this.binDir, 'yt-dlp-win.staging');
      try {
        onProgress({ stage: 'yt-dlp', percent: 0, text: `yt-dlp (${channel}) を取得中...` });
        await this._downloadFile(
          this.getYtdlpUrl(channel, true),
          zipPath,
          (pct) => onProgress({ stage: 'yt-dlp', percent: pct, text: `yt-dlp (${channel}) をダウンロード中... ${pct}%` })
        );
        onProgress({ stage: 'yt-dlp', percent: 100, text: 'yt-dlp を展開中...' });
        try { fs.rmSync(stagingDir, { recursive: true, force: true }); } catch (_) {}
        await this._extractZip(zipPath, stagingDir);
        try { fs.unlinkSync(zipPath); } catch (_) {}

        const stagedExe = findFileRecursive(stagingDir, 'yt-dlp.exe', 2);
        if (!stagedExe || !isValidExecutable(stagedExe, 100000)) {
          throw new Error('展開された yt-dlp.exe が無効です');
        }

        try { fs.rmSync(this.ytdlpOnedir, { recursive: true, force: true }); } catch (_) {}
        fs.renameSync(stagingDir, this.ytdlpOnedir);
        this.ytdlpPath = this._resolveActiveYtdlpPath();
        return;
      } catch (zipErr) {
        console.warn('[Engine] yt-dlp_win.zip install failed, falling back to yt-dlp.exe:', zipErr.message);
        try { fs.unlinkSync(zipPath); } catch (_) {}
        try { fs.rmSync(stagingDir, { recursive: true, force: true }); } catch (_) {}
      }
    }

    onProgress({ stage: 'yt-dlp', percent: 0, text: `yt-dlp (${channel}) を取得中...` });
    await this._downloadFile(
      this.getYtdlpUrl(channel, false),
      this.ytdlpStandalonePath,
      (pct) => onProgress({ stage: 'yt-dlp', percent: pct, text: `yt-dlp (${channel}) をダウンロード中... ${pct}%` })
    );
    if (!IS_WIN) {
      fs.chmodSync(this.ytdlpStandalonePath, 0o755);
    }
    this.ytdlpPath = this._resolveActiveYtdlpPath();
  }

  ensureOrUpdate(options = {}, onProgress = () => {}) {
    if (this._updating && this._updatePromise) {
      return this._updatePromise;
    }
    this._updating = true;
    this._updatePromise = this._doEnsureOrUpdate(options, onProgress).finally(() => {
      this._updating = false;
      this._updatePromise = null;
    });
    return this._updatePromise;
  }

  async _doEnsureOrUpdate(options = {}, onProgress = () => {}) {
    this._ensureDir(this.binDir);

    const force = Boolean(options.force);
    const channel = options.channel || this.store.getSettings().ytdlpChannel || 'nightly';

    try {
      const needYtdlp = force || !this.isReady() || (IS_WIN && !this.hasOnedirWinYtdlp());
      if (needYtdlp) {
        await this._installYtdlp(channel, onProgress);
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
        const ver = await this._runVersion(this.ytdlpPath, ['--version']);
        cache.ytdlp = {
          sig: this._getFileSignature(this.ytdlpPath),
          version: ver || `${channel} (OK)`,
        };
      }
      if (this.hasDeno()) {
        const raw = await this._runVersion(this.denoPath, ['--version']);
        const ver = raw ? raw.split(/\r?\n/)[0].replace(/^deno\s+/i, '').trim() : 'Installed';
        cache.deno = {
          sig: this._getFileSignature(this.denoPath),
          version: ver,
        };
      }
      this._writeVersionCache(cache);

      const status = await this.getStatus(false);
      onProgress({ stage: 'done', percent: 100, text: 'エンジン準備完了' });
      return { ok: true, status };
    } catch (err) {
      console.error('[Engine] Update failed:', err);
      onProgress({ stage: 'error', percent: 0, text: `エラー: ${err.message}` });
      return { ok: false, error: err.message, status: await this.getStatus(false) };
    }
  }

  getCommonArgs({ safeFallback = false } = {}) {
    const args = ['--no-color'];
    if (IS_WIN) {
      args.push('--windows-filenames');
    }
    if (this.ffmpegReady) {
      args.push('--ffmpeg-location', this.ffmpegDir);
    }
    if (this.hasDeno()) {
      if (IS_WIN) {
        args.push('--js-runtimes', 'deno');
      } else {
        args.push('--js-runtimes', `deno:${this.denoPath}`);
      }
      if (!safeFallback) {
        args.push('--remote-components', 'ejs:github');
      }
    }
    return args;
  }

  getSpawnEnv() {
    const env = { ...process.env };
    delete env.ELECTRON_ENABLE_LOGGING;
    delete env.ELECTRON_RUN_AS_NODE;

    const pathKey = Object.keys(env).find((k) => k.toLowerCase() === 'path') || 'PATH';
    const extraDirs = [
      path.dirname(this.ytdlpPath),
      this.binDir,
      this.ffmpegDir,
    ].filter(Boolean);
    const existingPath = env[pathKey] || '';
    env[pathKey] = [...extraDirs, existingPath].filter(Boolean).join(path.delimiter);

    env.PYTHONIOENCODING = 'utf-8';
    env.PYTHONUTF8 = '1';
    env.NO_COLOR = '1';
    env.TERM = 'dumb';
    return env;
  }
}

module.exports = EngineManager;
