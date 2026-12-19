const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');
const { powerSaveBlocker } = require('electron');

const IS_WIN = process.platform === 'win32';
const MAX_AUTO_RETRIES = 2;

const _utf8Fatal = new TextDecoder('utf-8', { fatal: true });
let _sjisDecoder = null;
try { _sjisDecoder = new TextDecoder('shift_jis'); } catch (_) {}

function decodeOutput(buf) {
  if (!buf || !buf.length) return '';
  if (typeof buf === 'string') return buf;
  try {
    return _utf8Fatal.decode(buf);
  } catch (_) {
    if (_sjisDecoder) {
      try { return _sjisDecoder.decode(buf); } catch (_) {}
    }
    return buf.toString('utf-8');
  }
}

function extractVideoIdHint(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const v = u.searchParams.get('v');
    if (v) return v;
    const seg = u.pathname.split('/').filter(Boolean).pop() || '';
    if (seg.length >= 6 && seg.length <= 20) return seg;
  } catch (_) {}
  return '';
}

function findVerifiedFile(outDir, candidatePath, startedAt, url) {
  const isTempExt = (fp) => /\.(part|ytdl|tmp|temp)$/i.test(fp);
  const check = (fp) => {
    if (!fp || isTempExt(fp)) return null;
    try {
      const st = fs.statSync(fp);
      if (st.isFile() && st.size > 0) return fp;
    } catch (_) {}
    return null;
  };
  const direct = check(candidatePath);
  if (direct) return direct;

  if (!outDir || !fs.existsSync(outDir)) return null;
  const idHint = extractVideoIdHint(url);
  let bestMatch = null;
  let bestMtime = 0;

  try {
    const entries = fs.readdirSync(outDir);
    for (const name of entries) {
      const full = path.join(outDir, name);
      if (!check(full)) continue;
      const st = fs.statSync(full);
      if (idHint && name.includes(`[${idHint}]`)) {
        if (st.mtimeMs >= bestMtime) {
          bestMtime = st.mtimeMs;
          bestMatch = full;
        }
      } else if (!bestMatch && st.mtimeMs >= startedAt) {
        if (st.mtimeMs >= bestMtime) {
          bestMtime = st.mtimeMs;
          bestMatch = full;
        }
      }
    }
  } catch (_) {}
  return bestMatch;
}

function sanitizeName(name) {
  if (!name) return '';
  return String(name)
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
}

function formatDuration(sec) {
  if (!sec || isNaN(sec)) return '';
  const s = Math.floor(Number(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }
  return `${m}:${String(r).padStart(2, '0')}`;
}

function stripPlaylistParams(rawUrl) {
  try {
    const u = new URL(rawUrl);
    u.searchParams.delete('list');
    u.searchParams.delete('index');
    u.searchParams.delete('start_radio');
    return u.toString();
  } catch {
    return rawUrl;
  }
}

function classifyUrl(rawUrl) {
  try {
    const u = new URL(rawUrl.trim());
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    const pathname = u.pathname || '';
    const isYt =
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtu.be';

    if (isYt) {
      const hasV = u.searchParams.has('v') || (host === 'youtu.be' && pathname.length > 1);
      const list = u.searchParams.get('list');
      if (hasV && list) {
        return { kind: 'video-in-playlist', url: u.toString(), listId: list };
      }
      if (pathname.startsWith('/playlist') && list) {
        return { kind: 'playlist', url: u.toString(), listId: list };
      }
      if (
        /^\/@[^/]+/.test(pathname) ||
        /^\/channel\/[^/]+/.test(pathname) ||
        /^\/c\/[^/]+/.test(pathname) ||
        /^\/user\/[^/]+/.test(pathname)
      ) {
        return { kind: 'channel', url: u.toString() };
      }
    }
    return { kind: 'single', url: u.toString() };
  } catch {
    return null;
  }
}

class QueueManager {
  constructor(store, engine, emitFn, hooks = {}) {
    this.store = store;
    this.engine = engine;
    this.emit = emitFn;
    this.onStatsChange = typeof hooks.onStatsChange === 'function' ? hooks.onStatsChange : () => {};
    this.onAllCompleted = typeof hooks.onAllCompleted === 'function' ? hooks.onAllCompleted : () => {};

    this.items = this.store.loadQueue();
    this.itemMap = new Map();
    for (const item of this.items) {
      this.itemMap.set(item.id, item);
    }

    this.activeProcs = new Map(); // id -> ChildProcess
    this.globalPaused = false;
    this.powerBlockerId = null;

    // Run-batch tracking for smooth Dock / Taskbar progress & completion detection
    this._wasWorking = false;
    this._runTotal = 0;
    this._runCompleted = 0;
    this._runSucceeded = 0;
    this._runSkipped = 0;
    this._runFailed = 0;
    this._lastRunError = '';

    // Throttled batch emitter for silky-smooth UI even with 1000+ items
    this._dirtyUpdates = new Map();
    this._flushInterval = setInterval(() => this._flushProgressBatch(), 120);
  }

  getAll() {
    return this.items;
  }

  getStats() {
    let active = 0;
    let queued = 0;
    let done = 0;
    let error = 0;
    let paused = 0;
    let activeProgressSum = 0;

    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      const st = it.status;
      if (st === 'downloading' || st === 'merging') {
        active++;
        activeProgressSum += Math.max(0, Math.min(100, Number(it.progress) || 0)) / 100;
      } else if (st === 'queued') {
        queued++;
      } else if (st === 'done' || st === 'skipped') {
        done++;
      } else if (st === 'error') {
        error++;
      } else if (st === 'paused') {
        paused++;
      }
    }

    const remaining = active + queued;
    if (remaining > 0) {
      this._wasWorking = true;
      const neededTotal = this._runCompleted + remaining;
      if (neededTotal > this._runTotal) {
        this._runTotal = neededTotal;
      }
    }

    let overallProgress = 0;
    if (remaining > 0 && this._runTotal > 0) {
      overallProgress = Math.max(0, Math.min(0.99, (this._runCompleted + activeProgressSum) / this._runTotal));
    }

    return {
      total: this.items.length,
      active,
      queued,
      remaining,
      done,
      error,
      paused,
      overallProgress,
      globalPaused: this.globalPaused,
    };
  }

  _checkRunCompletion() {
    const stats = this.getStats();
    this.onStatsChange(stats);

    if (this._wasWorking && stats.remaining === 0 && !this.globalPaused) {
      const summary = {
        succeeded: this._runSucceeded,
        skipped: this._runSkipped,
        failed: this._runFailed,
        total: this._runCompleted,
        lastError: this._lastRunError,
      };
      this._wasWorking = false;
      this._runTotal = 0;
      this._runCompleted = 0;
      this._runSucceeded = 0;
      this._runSkipped = 0;
      this._runFailed = 0;
      this._lastRunError = '';

      if (summary.total > 0) {
        this.emit('queue:all-completed', summary);
        this.onAllCompleted(summary);
      }
    }
  }

  _updateSleepBlocker() {
    const settings = this.store.getSettings();
    const shouldBlock = settings.preventSleep && this.activeProcs.size > 0;
    if (shouldBlock && this.powerBlockerId === null) {
      this.powerBlockerId = powerSaveBlocker.start('prevent-app-suspension');
    } else if (!shouldBlock && this.powerBlockerId !== null) {
      if (powerSaveBlocker.isStarted(this.powerBlockerId)) {
        powerSaveBlocker.stop(this.powerBlockerId);
      }
      this.powerBlockerId = null;
    }
  }

  _scheduleUpdate(item, immediate = false) {
    this._dirtyUpdates.set(item.id, {
      id: item.id,
      title: item.title,
      status: item.status,
      statusText: item.statusText,
      progress: item.progress,
      speed: item.speed,
      eta: item.eta,
      size: item.size,
      filePath: item.filePath,
      error: item.error,
      subfolder: item.subfolder,
    });
    if (immediate) {
      this._flushProgressBatch();
    }
  }

  _flushProgressBatch() {
    if (this._dirtyUpdates.size === 0) return;
    const updates = Array.from(this._dirtyUpdates.values());
    this._dirtyUpdates.clear();
    const stats = this.getStats();
    this.emit('queue:batch-update', { updates, stats });
    this.onStatsChange(stats);
  }

  _emitFullReset() {
    this._dirtyUpdates.clear();
    this.store.saveQueueDebounced(this.items);
    const stats = this.getStats();
    this.emit('queue:sync', { items: this.items, stats });
    this.onStatsChange(stats);
  }

  _createItem({ url, title, duration, format, maxResolution, audioBitrate, subfolder, noPlaylist }) {
    const settings = this.store.getSettings();
    return {
      id: crypto.randomUUID(),
      url,
      title: title || url,
      duration: duration || '',
      format: format || settings.format || 'original',
      maxResolution: maxResolution || settings.maxResolution || 'best',
      audioBitrate: audioBitrate || settings.audioBitrate || '320K',
      subfolder: subfolder || '',
      noPlaylist: Boolean(noPlaylist),
      status: 'queued',      // queued | downloading | merging | paused | done | skipped | error
      statusText: '待機中',
      progress: 0,
      speed: '',
      eta: '',
      size: '',
      filePath: '',
      error: '',
      retries: 0,
      createdAt: Date.now(),
    };
  }

  analyzeInput(rawInput) {
    const urls = String(rawInput || '')
      .split(/[\r\n\s]+/)
      .map((s) => s.trim())
      .filter((s) => /^https?:\/\//i.test(s));

    const unique = Array.from(new Set(urls));
    return unique.map((u) => classifyUrl(u)).filter(Boolean);
  }

  async addUrls(entries, options = {}) {
    if (this.engine._updating) {
      await this.engine.waitUntilReady();
    }
    if (!this.engine.isReady()) {
      return { ok: false, error: 'エンジンの準備が完了していません。設定＞更新・エンジンで「エンジンを最新に更新」を押してください。' };
    }

    const addedItems = [];
    const errors = [];

    for (const entry of entries) {
      const mode = entry.mode || entry.kind || 'single'; // single | playlist | channel
      const url = entry.url;

      if (mode === 'playlist' || mode === 'channel') {
        this.emit('queue:resolving', { active: true, text: 'リスト / チャンネルを解析中...' });
        try {
          const resolved = await this._resolveCollection(url);
          if (resolved.entries.length === 0) {
            errors.push(`動画が見つかりませんでした: ${url}`);
          } else {
            const subfolder = this.store.getSettings().autoSubfolder
              ? sanitizeName(resolved.collectionTitle)
              : '';
            for (const v of resolved.entries) {
              const item = this._createItem({
                url: v.url,
                title: v.title,
                duration: v.duration,
                format: options.format,
                maxResolution: options.maxResolution,
                audioBitrate: options.audioBitrate,
                subfolder,
                noPlaylist: true,
              });
              this.items.push(item);
              this.itemMap.set(item.id, item);
              addedItems.push(item);
            }
          }
        } catch (err) {
          errors.push(`展開エラー: ${err.message}`);
        } finally {
          this.emit('queue:resolving', { active: false, text: '' });
        }
      } else {
        const cleanUrl = entry.stripPlaylist ? stripPlaylistParams(url) : url;
        const item = this._createItem({
          url: cleanUrl,
          title: cleanUrl,
          format: options.format,
          maxResolution: options.maxResolution,
          audioBitrate: options.audioBitrate,
          subfolder: '',
          noPlaylist: true,
        });
        this.items.push(item);
        this.itemMap.set(item.id, item);
        addedItems.push(item);
      }
    }

    if (addedItems.length > 0) {
      this.store.saveQueueDebounced(this.items);
      const stats = this.getStats();
      this.emit('queue:added', { items: addedItems, stats });
      this.onStatsChange(stats);
      if (this.store.getSettings().autoStart && !this.globalPaused) {
        this.pump();
      }
    }

    return { ok: true, addedCount: addedItems.length, errors };
  }

  _resolveCollection(url) {
    return new Promise((resolve, reject) => {
      const settings = this.store.getSettings();
      const args = [
        '--flat-playlist',
        '--dump-single-json',
        '--ignore-errors',
        '--no-warnings',
        ...this.engine.getCommonArgs(),
      ];

      if (settings.cookiesBrowser && settings.cookiesBrowser !== 'none') {
        args.push('--cookies-from-browser', settings.cookiesBrowser);
      }

      args.push(url);

      execFile(
        this.engine.ytdlpPath,
        args,
        {
          encoding: 'buffer',
          maxBuffer: 50 * 1024 * 1024,
          timeout: 120000,
          windowsHide: true,
          shell: false,
          env: this.engine.getSpawnEnv(),
        },
        (err, stdoutBuf, stderrBuf) => {
          const stdout = decodeOutput(stdoutBuf);
          const stderr = decodeOutput(stderrBuf);
          if (err && !stdout) {
            return reject(new Error((stderr || err.message || '解析に失敗しました').trim().slice(0, 220)));
          }
          try {
            const json = JSON.parse(stdout);
            const collectionTitle = json.title || json.channel || json.uploader || 'Collection';
            const rawEntries = Array.isArray(json.entries) ? json.entries : [];
            const entries = [];

            const flatten = (list) => {
              for (const e of list) {
                if (!e) continue;
                if (Array.isArray(e.entries)) {
                  flatten(e.entries);
                  continue;
                }
                const entryUrl =
                  e.url && /^https?:\/\//.test(e.url)
                    ? e.url
                    : e.webpage_url || (e.id ? `https://www.youtube.com/watch?v=${e.id}` : null);
                if (!entryUrl) continue;
                if (e.title === '[Private video]' || e.title === '[Deleted video]') continue;
                entries.push({
                  url: entryUrl,
                  title: e.title || entryUrl,
                  duration: formatDuration(e.duration),
                });
              }
            };

            flatten(rawEntries);
            resolve({ collectionTitle, entries });
          } catch (parseErr) {
            reject(new Error('プレイリスト情報の解析に失敗しました'));
          }
        }
      );
    });
  }

  pump() {
    if (this.globalPaused || this.engine._updating || !this.engine.isReady()) return;

    const settings = this.store.getSettings();
    const limit = Math.max(1, Math.min(10, Number(settings.maxConcurrent) || 5));

    while (this.activeProcs.size < limit) {
      const next = this.items.find((it) => it.status === 'queued');
      if (!next) break;
      this._startItem(next);
    }
    this._updateSleepBlocker();
  }

  _buildDownloadArgs(item, { safeFallback = false } = {}) {
    const settings = this.store.getSettings();
    let outDir = settings.downloadDir;
    if (item.subfolder && settings.autoSubfolder) {
      outDir = path.join(outDir, sanitizeName(item.subfolder));
    }
    if (!fs.existsSync(outDir)) {
      fs.mkdirSync(outDir, { recursive: true });
    }

    const args = [
      '--newline',
      '--progress',
      '--ignore-config',
      '--continue',
      ...(IS_WIN ? ['--no-part'] : []),
      '--progress-template',
      'download:RDPROG|%(progress.status)s|%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s|%(progress._total_bytes_str)s|%(progress._total_bytes_estimate_str)s',
      '--print',
      'before_dl:RDTITLE|%(title)s',
      '--print',
      'after_move:RDFILE|%(filepath)s',
      '--no-simulate',
      '--no-quiet',
      '-P',
      outDir,
      '-o',
      '%(title).80s [%(id)s].%(ext)s',
      ...this.engine.getCommonArgs({ safeFallback }),
    ];

    if (item.noPlaylist) {
      args.push('--no-playlist');
    }

    if (settings.skipDuplicates && !safeFallback) {
      args.push('--download-archive', this.store.getArchivePath());
    }

    if (settings.speedLimit && settings.speedLimit !== '0') {
      args.push('--limit-rate', settings.speedLimit);
    }

    if (settings.cookiesBrowser && settings.cookiesBrowser !== 'none' && !safeFallback) {
      args.push('--cookies-from-browser', settings.cookiesBrowser);
    }

    const fmt = item.format || 'original';
    const maxRes = item.maxResolution || 'best';
    const resFilter = maxRes !== 'best' ? `[height<=${maxRes}]` : '';
    const isAudioOnly = ['mp3', 'wav', 'flac', 'm4a'].includes(fmt);

    if (safeFallback && !isAudioOnly) {
      args.push('-f', `bv*${resFilter}+ba/b${resFilter}/bv*+ba/b`, '--merge-output-format', 'mp4');
    } else if (fmt === 'original') {
      args.push(
        '-f',
        `bv*${resFilter}[ext=mp4]+ba[ext=m4a]/bv*${resFilter}+ba/b${resFilter}/bv*+ba/b`,
        '--merge-output-format',
        'mp4'
      );
    } else if (fmt === 'mp4') {
      args.push(
        '-f',
        `bv*${resFilter}[ext=mp4]+ba[ext=m4a]/bv*${resFilter}[vcodec^=avc]+ba[acodec^=mp4a]/bv*${resFilter}+ba/b`,
        '-S',
        'vcodec:h264,res,acodec:m4a',
        '--merge-output-format',
        'mp4'
      );
    } else if (fmt === 'mp3') {
      args.push('-x', '--audio-format', 'mp3', '--audio-quality', item.audioBitrate || '320K');
    } else if (fmt === 'wav') {
      args.push('-x', '--audio-format', 'wav');
    } else if (fmt === 'flac') {
      args.push('-x', '--audio-format', 'flac');
    } else if (fmt === 'm4a') {
      args.push('-x', '--audio-format', 'm4a', '--audio-quality', '0');
    }

    if (!safeFallback) {
      if (settings.embedMetadata) {
        args.push('--embed-metadata');
      }
      if (settings.embedChapters && !isAudioOnly) {
        args.push('--embed-chapters');
      }
      if (settings.embedThumbnail && fmt !== 'wav') {
        args.push('--embed-thumbnail');
      }
      if (settings.embedSubs && !isAudioOnly) {
        args.push('--embed-subs', '--sub-langs', 'ja.*,ja,en.*,en');
      }
    }

    args.push(item.url);
    return { args, outDir };
  }

  _startItem(item) {
    item.status = 'downloading';
    item.statusText = '接続中...';
    item.error = '';
    this._scheduleUpdate(item, true);

    const safeFallback = item.retries >= MAX_AUTO_RETRIES;
    const startedAt = Date.now() - 2500;
    const { args, outDir } = this._buildDownloadArgs(item, { safeFallback });
    const proc = spawn(this.engine.ytdlpPath, args, {
      windowsHide: true,
      shell: false,
      detached: false,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: this.engine.getSpawnEnv(),
    });

    this.activeProcs.set(item.id, proc);
    this._updateSleepBlocker();

    let stdoutBuf = '';
    let stdoutTail = '';
    let stderrTail = '';
    let wasSkippedArchive = false;

    const handleLine = (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;

      if (trimmed.startsWith('RDTITLE|')) {
        const t = trimmed.slice('RDTITLE|'.length).trim();
        if (t && t !== 'NA') {
          item.title = t;
          this._scheduleUpdate(item);
        }
        return;
      }

      if (trimmed.startsWith('RDFILE|')) {
        const fp = trimmed.slice('RDFILE|'.length).trim();
        if (fp && fp !== 'NA') {
          item.filePath = fp;
          this._scheduleUpdate(item);
        }
        return;
      }

      if (trimmed.startsWith('RDPROG|')) {
        const parts = trimmed.split('|');
        const st = (parts[1] || '').trim();
        const pctStr = (parts[2] || '').replace('%', '').trim();
        const speedStr = (parts[3] || '').trim();
        const etaStr = (parts[4] || '').trim();
        const totalStr = (parts[5] || '').trim();
        const estStr = (parts[6] || '').trim();

        const pct = parseFloat(pctStr);
        if (!isNaN(pct)) {
          item.progress = Math.max(0, Math.min(100, pct));
        }
        item.speed = speedStr && speedStr !== 'NA' ? speedStr : '';
        item.eta = etaStr && etaStr !== 'NA' ? etaStr : '';
        const sz = totalStr && totalStr !== 'NA' ? totalStr : (estStr && estStr !== 'NA' ? estStr : '');
        if (sz) item.size = sz;

        if (st === 'finished') {
          item.status = 'merging';
          item.progress = 100;
          item.statusText = '結合・変換中...';
          item.speed = '';
          item.eta = '';
        } else {
          item.status = 'downloading';
          item.statusText = 'ダウンロード中';
        }
        this._scheduleUpdate(item);
        return;
      }

      if (trimmed.includes('has already been recorded in the archive')) {
        wasSkippedArchive = true;
        return;
      }

      const mMerge = trimmed.match(/^\[Merger\]\s+Merging formats into "(.+)"$/);
      if (mMerge && mMerge[1]) {
        item.filePath = mMerge[1].trim();
      }
      const mDest = trimmed.match(/^\[(?:download|ExtractAudio|Fixup[^\]]*)\]\s+Destination:\s+(.+)$/);
      if (mDest && mDest[1]) {
        item.filePath = mDest[1].trim();
      }
      const mAlready = trimmed.match(/^\[download\]\s+(.+?)\s+has already been downloaded$/);
      if (mAlready && mAlready[1]) {
        item.filePath = mAlready[1].trim();
      }

      if (
        trimmed.startsWith('[Merger]') ||
        trimmed.startsWith('[ExtractAudio]') ||
        trimmed.startsWith('[EmbedThumbnail]') ||
        trimmed.startsWith('[Metadata]')
      ) {
        item.status = 'merging';
        item.statusText = '後処理・結合中...';
        item.speed = '';
        item.eta = '';
        this._scheduleUpdate(item);
      }
    };

    proc.stdout.on('data', (chunk) => {
      const dec = decodeOutput(chunk);
      stdoutTail = (stdoutTail + dec).slice(-2500);
      stdoutBuf += dec;
      const lines = stdoutBuf.split(/\r?\n/);
      stdoutBuf = lines.pop() || '';
      for (const l of lines) handleLine(l);
    });

    proc.stderr.on('data', (chunk) => {
      const text = decodeOutput(chunk);
      stderrTail = (stderrTail + text).slice(-2000);
      if (text.includes('has already been recorded in the archive')) {
        wasSkippedArchive = true;
      }
    });

    proc.on('close', (code) => {
      if (stdoutBuf.trim()) handleLine(stdoutBuf);
      this.activeProcs.delete(item.id);

      // If user explicitly paused or removed item, do not overwrite status
      if (!this.itemMap.has(item.id)) {
        this._updateSleepBlocker();
        this.pump();
        return;
      }
      if (item.status === 'paused') {
        item.speed = '';
        item.eta = '';
        item.statusText = '一時停止中';
        this._scheduleUpdate(item, true);
        this.store.saveQueueDebounced(this.items);
        this._updateSleepBlocker();
        this.pump();
        return;
      }

      const writeDebugLog = (reason) => {
        try {
          const logText = [
            `=== RiftDrop Download Debug Log (${new Date().toISOString()}) ===`,
            `Reason: ${reason}`,
            `Platform: ${process.platform} (${process.arch})`,
            `ytdlpPath: ${this.engine.ytdlpPath}`,
            `denoPath: ${this.engine.denoPath} (exists=${this.engine.hasDeno()})`,
            `ffmpegDir: ${this.engine.ffmpegDir} (ffmpeg=${this.engine.ffmpegReady}, ffprobe=${this.engine.ffprobeReady})`,
            `SafeFallback: ${safeFallback}`,
            `ExitCode: ${code}`,
            `URL: ${item.url}`,
            `outDir: ${outDir}`,
            `candidateFile: ${item.filePath}`,
            `Args: ${JSON.stringify(args)}`,
            '--- STDOUT TAIL ---',
            stdoutTail || '(empty)',
            '--- STDERR TAIL ---',
            stderrTail || '(empty)',
            '',
          ].join('\n');
          fs.writeFileSync(path.join(this.store.userDataDir, 'last-download-debug.log'), logText, 'utf-8');
        } catch (_) {}
      };

      if (wasSkippedArchive) {
        const verifiedExisting = findVerifiedFile(outDir, item.filePath, 0, item.url);
        if (!verifiedExisting && item.retries < MAX_AUTO_RETRIES && !this.globalPaused) {
          item.retries = MAX_AUTO_RETRIES;
          item.status = 'queued';
          item.speed = '';
          item.eta = '';
          item.statusText = 'ファイル未検出のため再取得中...';
          this._scheduleUpdate(item, true);
          setTimeout(() => this.pump(), 800);
        } else {
          if (verifiedExisting) item.filePath = verifiedExisting;
          item.status = 'skipped';
          item.progress = 100;
          item.speed = '';
          item.eta = '';
          item.statusText = '重複スキップ済み';
          this._runCompleted += 1;
          this._runSkipped += 1;
          this._scheduleUpdate(item, true);
        }
      } else if (code === 0) {
        const verifiedPath = findVerifiedFile(outDir, item.filePath, startedAt, item.url);
        if (verifiedPath) {
          item.filePath = verifiedPath;
          item.status = 'done';
          item.progress = 100;
          item.speed = '';
          item.eta = '';
          item.statusText = '完了';
          this._runCompleted += 1;
          this._runSucceeded += 1;
          this._scheduleUpdate(item, true);
        } else if (item.retries < MAX_AUTO_RETRIES && !this.globalPaused) {
          writeDebugLog('EXIT_0_NO_FILE_RETRY');
          item.retries = MAX_AUTO_RETRIES;
          item.status = 'queued';
          item.speed = '';
          item.eta = '';
          item.statusText = '互換モードで再試行中...';
          this._scheduleUpdate(item, true);
          setTimeout(() => this.pump(), 1200);
        } else {
          writeDebugLog('EXIT_0_NO_FILE');
          const cleanErr = this._extractFriendlyError(stderrTail, stdoutTail, 0) || 'ファイルが保存されませんでした（設定＞更新・エンジン＞失敗ログを開く で詳細確認できます）';
          item.status = 'error';
          item.speed = '';
          item.eta = '';
          item.statusText = '保存失敗';
          item.error = cleanErr;
          this._lastRunError = cleanErr;
          this._runCompleted += 1;
          this._runFailed += 1;
          this._scheduleUpdate(item, true);
        }
      } else {
        const cleanErr = this._extractFriendlyError(stderrTail, stdoutTail, code);
        writeDebugLog(`EXIT_${code}`);
        if (item.retries < MAX_AUTO_RETRIES && !this.globalPaused) {
          item.retries += 1;
          item.status = 'queued';
          item.speed = '';
          item.eta = '';
          item.statusText = item.retries >= MAX_AUTO_RETRIES
            ? '互換モードで再試行待機...'
            : `リトライ待機 (${item.retries}/${MAX_AUTO_RETRIES})...`;
          item.error = cleanErr;
          this._scheduleUpdate(item, true);
          setTimeout(() => this.pump(), item.retries * 2000);
        } else {
          item.status = 'error';
          item.speed = '';
          item.eta = '';
          item.statusText = '失敗';
          item.error = cleanErr;
          this._lastRunError = cleanErr;
          this._runCompleted += 1;
          this._runFailed += 1;
          this._scheduleUpdate(item, true);
        }
      }

      this.store.saveQueueDebounced(this.items);
      this._updateSleepBlocker();
      this.pump();
      this._checkRunCompletion();
    });

    proc.on('error', (err) => {
      this.activeProcs.delete(item.id);
      const msg = err && err.message ? err.message : 'yt-dlp の起動に失敗しました';
      try {
        fs.writeFileSync(
          path.join(this.store.userDataDir, 'last-download-debug.log'),
          `=== SPAWN ERROR (${new Date().toISOString()}) ===\nytdlpPath: ${this.engine.ytdlpPath}\nError: ${msg}\n`,
          'utf-8'
        );
      } catch (_) {}
      if (this.itemMap.has(item.id)) {
        item.status = 'error';
        item.statusText = '起動エラー';
        item.error = msg;
        this._lastRunError = msg;
        this._runCompleted += 1;
        this._runFailed += 1;
        this._scheduleUpdate(item, true);
      }
      this._updateSleepBlocker();
      this.pump();
      this._checkRunCompletion();
    });
  }

  _extractFriendlyError(stderr, stdout, code) {
    const combined = `${String(stderr || '')}\n${String(stdout || '')}`
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const errLines = combined.filter((l) => /^ERROR:/i.test(l));
    if (errLines.length > 0) {
      return errLines[errLines.length - 1].replace(/^ERROR:\s*/i, '').slice(0, 200);
    }
    const warnLines = combined.filter((l) => /^WARNING:/i.test(l) && !/No supported JavaScript/i.test(l));
    if (warnLines.length > 0) {
      return warnLines[warnLines.length - 1].slice(0, 200);
    }
    const nonProg = combined.filter((l) => !l.startsWith('RDPROG|') && !l.startsWith('RDTITLE|'));
    if (nonProg.length > 0) {
      return nonProg[nonProg.length - 1].slice(0, 200);
    }
    return code === 0 ? '' : `プロセス終了コード ${code}`;
  }

  _killProc(id) {
    const proc = this.activeProcs.get(id);
    if (!proc) return;
    try {
      if (IS_WIN && proc.pid) {
        const killer = spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], {
          windowsHide: true,
          shell: false,
          stdio: 'ignore',
        });
        killer.on('error', () => {});
      } else {
        proc.kill('SIGTERM');
        setTimeout(() => {
          try { proc.kill('SIGKILL'); } catch (_) {}
        }, 1500);
      }
    } catch (_) {}
  }

  pauseItem(id) {
    const item = this.itemMap.get(id);
    if (!item) return;
    if (item.status === 'downloading' || item.status === 'merging') {
      item.status = 'paused';
      item.statusText = '一時停止中';
      item.speed = '';
      item.eta = '';
      this._killProc(id);
      this._scheduleUpdate(item, true);
    } else if (item.status === 'queued') {
      item.status = 'paused';
      item.statusText = '一時停止中';
      this._scheduleUpdate(item, true);
    }
    this.store.saveQueueDebounced(this.items);
  }

  resumeItem(id) {
    const item = this.itemMap.get(id);
    if (!item) return;
    if (item.status === 'paused' || item.status === 'error') {
      item.status = 'queued';
      item.statusText = '待機中';
      item.error = '';
      item.retries = 0;
      this._scheduleUpdate(item, true);
      this.store.saveQueueDebounced(this.items);
      if (this.globalPaused) {
        this.globalPaused = false;
      }
      this.pump();
    }
  }

  removeItem(id) {
    const item = this.itemMap.get(id);
    if (!item) return;
    this.itemMap.delete(id);
    this.items = this.items.filter((x) => x.id !== id);
    this._killProc(id);
    this._emitFullReset();
    this._updateSleepBlocker();
    this.pump();
  }

  removeItems(ids) {
    if (!Array.isArray(ids) || ids.length === 0) return 0;
    const idSet = new Set(ids);
    let removed = 0;
    for (const id of idSet) {
      if (this.itemMap.has(id)) {
        this.itemMap.delete(id);
        this._killProc(id);
        removed += 1;
      }
    }
    if (removed > 0) {
      this.items = this.items.filter((x) => !idSet.has(x.id));
      this._emitFullReset();
      this._updateSleepBlocker();
      this.pump();
    }
    return removed;
  }

  prioritizeItem(id) {
    const idx = this.items.findIndex((x) => x.id === id);
    if (idx <= 0) return;
    const [item] = this.items.splice(idx, 1);
    this.items.unshift(item);
    this._emitFullReset();
    this.pump();
  }

  toggleGlobalPause() {
    this.globalPaused = !this.globalPaused;
    if (this.globalPaused) {
      for (const [id] of this.activeProcs.entries()) {
        const item = this.itemMap.get(id);
        if (item) {
          item.status = 'paused';
          item.statusText = '一時停止中';
          item.speed = '';
          item.eta = '';
          this._scheduleUpdate(item);
        }
        this._killProc(id);
      }
      this._flushProgressBatch();
      this.store.saveQueueDebounced(this.items);
    } else {
      for (const item of this.items) {
        if (item.status === 'paused') {
          item.status = 'queued';
          item.statusText = '待機中';
          this._scheduleUpdate(item);
        }
      }
      this._flushProgressBatch();
      this.store.saveQueueDebounced(this.items);
      this.pump();
    }
    const stats = this.getStats();
    this.onStatsChange(stats);
    return stats;
  }

  retryAllFailed() {
    let changed = false;
    for (const item of this.items) {
      if (item.status === 'error') {
        item.status = 'queued';
        item.statusText = '待機中';
        item.error = '';
        item.retries = 0;
        changed = true;
      }
    }
    if (changed) {
      this.globalPaused = false;
      this._emitFullReset();
      this.pump();
    }
  }

  clearCompleted() {
    const before = this.items.length;
    this.items = this.items.filter((it) => {
      if (it.status === 'done' || it.status === 'skipped') {
        this.itemMap.delete(it.id);
        return false;
      }
      return true;
    });
    if (this.items.length !== before) {
      this._emitFullReset();
    }
  }

  clearAll() {
    for (const [id] of this.activeProcs.entries()) {
      this._killProc(id);
    }
    this.activeProcs.clear();
    this.items = [];
    this.itemMap.clear();
    this._wasWorking = false;
    this._runTotal = 0;
    this._runCompleted = 0;
    this._runSucceeded = 0;
    this._runSkipped = 0;
    this._runFailed = 0;
    this._lastRunError = '';
    this._emitFullReset();
    this._updateSleepBlocker();
  }

  shutdown() {
    clearInterval(this._flushInterval);
    for (const [id] of this.activeProcs.entries()) {
      this._killProc(id);
    }
    this.activeProcs.clear();
    this.store.flushQueue(this.items);
    this._updateSleepBlocker();
  }
}

module.exports = QueueManager;
