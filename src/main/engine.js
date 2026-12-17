const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFile } = require('child_process');
const { app } = require('electron');

const IS_WIN = process.platform === 'win32';
const IS_MAC = process.platform === 'darwin';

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

  _prepareFfmpegSuite() {
    // yt-dlp expects both ffmpeg and ffprobe in the same --ffmpeg-location directory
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
            if (destStat.size === srcStat.size) {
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

  async getStatus() {
    const ytdlpInstalled = this.isReady();
    const denoInstalled = this.hasDeno();
    const ffmpegInstalled = this.ffmpegReady && this.ffprobeReady;

    let ytdlpVersion = null;
    let denoVersion = null;

    if (ytdlpInstalled) {
      ytdlpVersion = await this._runVersion(this.ytdlpPath, ['--version']);
    }
    if (denoInstalled) {
      const raw = await this._runVersion(this.denoPath, ['--version']);
      denoVersion = raw ? raw.split('\n')[0].replace(/^deno\s+/i, '').trim() : null;
    }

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
      execFile(binPath, args, { timeout: 10000, windowsHide: true }, (err, stdout) => {
        if (err) return resolve(null);
        resolve((stdout || '').trim());
      });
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
            'User-Agent': 'RiftDrop/1.0.0',
            Accept: 'application/octet-stream, */*',
          },
        },
        (res) => {
          if (
            res.statusCode >= 300 &&
            res.statusCode < 400 &&
            res.headers.location
          ) {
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

  _extractZip(zipPath, targetDir) {
    return new Promise((resolve, reject) => {
      if (IS_WIN) {
        const psCmd = `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${targetDir.replace(/'/g, "''")}' -Force`;
        execFile(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-Command', psCmd],
          { windowsHide: true, timeout: 60000 },
          (err, _stdout, stderr) => {
            if (err) return reject(new Error(stderr || err.message));
            resolve();
          }
        );
      } else {
        execFile(
          '/usr/bin/unzip',
          ['-o', zipPath, '-d', targetDir],
          { timeout: 60000 },
          (err, _stdout, stderr) => {
            if (err) return reject(new Error(stderr || err.message));
            resolve();
          }
        );
      }
    });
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
      const status = await this.getStatus();
      onProgress({ stage: 'done', percent: 100, text: 'エンジン準備完了' });
      return { ok: true, status };
    } catch (err) {
      console.error('[Engine] Update failed:', err);
      onProgress({ stage: 'error', percent: 0, text: `エラー: ${err.message}` });
      return { ok: false, error: err.message, status: await this.getStatus() };
    } finally {
      this._updating = false;
    }
  }

  getCommonArgs() {
    const args = [];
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
    return {
      ...process.env,
      PYTHONIOENCODING: 'utf-8',
      PYTHONUTF8: '1',
    };
  }
}

module.exports = EngineManager;
