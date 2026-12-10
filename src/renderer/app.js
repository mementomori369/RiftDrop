(() => {
  'use strict';

  const api = window.riftApi;
  const ROW_HEIGHT = 74;
  const OVERSCAN = 8;

  const state = {
    settings: null,
    items: [],
    itemMap: new Map(),
    filtered: [],
    filter: 'all',
    stats: { total: 0, active: 0, queued: 0, done: 0, error: 0, paused: 0, globalPaused: false },
    engineReady: false,
    renderRange: { start: -1, end: -1 },
  };

  // DOM refs
  const $ = (id) => document.getElementById(id);
  const el = {
    engineDot: $('engineDot'),
    resolvingPill: $('resolvingPill'),
    resolvingText: $('resolvingText'),
    engineBanner: $('engineBanner'),
    engineBannerText: $('engineBannerText'),
    engineBannerPct: $('engineBannerPct'),
    engineBannerBar: $('engineBannerBar'),
    btnClipboardToggle: $('btnClipboardToggle'),
    btnOpenFolder: $('btnOpenFolder'),
    btnOpenSettings: $('btnOpenSettings'),
    winControls: $('winControls'),
    btnWinMin: $('btnWinMin'),
    btnWinMax: $('btnWinMax'),
    btnWinClose: $('btnWinClose'),
    urlInput: $('urlInput'),
    btnPaste: $('btnPaste'),
    btnAdd: $('btnAdd'),
    formatPills: $('formatPills'),
    resGroup: $('resGroup'),
    resPills: $('resPills'),
    bitrateGroup: $('bitrateGroup'),
    bitratePills: $('bitratePills'),
    concurrentChip: $('concurrentChip'),
    concurrentChipVal: $('concurrentChipVal'),
    filterTabs: $('filterTabs'),
    cntAll: $('cntAll'),
    cntActive: $('cntActive'),
    cntDone: $('cntDone'),
    cntError: $('cntError'),
    btnGlobalPause: $('btnGlobalPause'),
    globalPauseLabel: $('globalPauseLabel'),
    btnRetryFailed: $('btnRetryFailed'),
    btnClearDone: $('btnClearDone'),
    btnClearAll: $('btnClearAll'),
    queueViewport: $('queueViewport'),
    queueEmpty: $('queueEmpty'),
    virtualSpacer: $('virtualSpacer'),
    virtualContent: $('virtualContent'),
    drawerBackdrop: $('drawerBackdrop'),
    settingsDrawer: $('settingsDrawer'),
    btnCloseSettings: $('btnCloseSettings'),
    drawerTabs: $('drawerTabs'),
    setDownloadDir: $('setDownloadDir'),
    btnBrowseDir: $('btnBrowseDir'),
    setMaxConcurrent: $('setMaxConcurrent'),
    setConcurrentVal: $('setConcurrentVal'),
    setPlaylistBehavior: $('setPlaylistBehavior'),
    setAutoStart: $('setAutoStart'),
    setClipboardMonitor: $('setClipboardMonitor'),
    setClipboardAutoAdd: $('setClipboardAutoAdd'),
    setAudioBitrate: $('setAudioBitrate'),
    setAutoSubfolder: $('setAutoSubfolder'),
    setSkipDuplicates: $('setSkipDuplicates'),
    btnClearArchive: $('btnClearArchive'),
    setEmbedMetadata: $('setEmbedMetadata'),
    setEmbedThumbnail: $('setEmbedThumbnail'),
    setEmbedChapters: $('setEmbedChapters'),
    setEmbedSubs: $('setEmbedSubs'),
    statYtdlp: $('statYtdlp'),
    statDeno: $('statDeno'),
    statFfmpeg: $('statFfmpeg'),
    setYtdlpChannel: $('setYtdlpChannel'),
    btnUpdateEngine: $('btnUpdateEngine'),
    setSpeedLimit: $('setSpeedLimit'),
    setPreventSleep: $('setPreventSleep'),
    setCookiesBrowser: $('setCookiesBrowser'),
    playlistModal: $('playlistModal'),
    modalUrlPreview: $('modalUrlPreview'),
    btnModalCancel: $('btnModalCancel'),
    btnModalSingle: $('btnModalSingle'),
    btnModalPlaylist: $('btnModalPlaylist'),
    toastContainer: $('toastContainer'),
  };

  // ---------------- Utilities ----------------
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toast(message, isError = false) {
    const div = document.createElement('div');
    div.className = `toast${isError ? ' error' : ''}`;
    div.textContent = message;
    el.toastContainer.appendChild(div);
    setTimeout(() => {
      div.style.opacity = '0';
      div.style.transition = 'opacity 0.25s';
      setTimeout(() => div.remove(), 260);
    }, 2800);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme || 'cyan');
    document.querySelectorAll('[data-theme-pick]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.themePick === theme);
    });
  }

  function formatBadgeLabel(item) {
    const fmt = (item.format || 'original').toUpperCase();
    if (fmt === 'MP3') return `MP3 ${(item.audioBitrate || '320K').replace('K', 'k')}`;
    if (fmt === 'ORIGINAL' || fmt === 'MP4') {
      const r = item.maxResolution && item.maxResolution !== 'best'
        ? (item.maxResolution === '2160' ? '4K' : `${item.maxResolution}p`)
        : 'MAX';
      return `${fmt} · ${r}`;
    }
    return fmt;
  }

  // ---------------- Settings UI Sync ----------------
  function syncSettingsUI(s) {
    state.settings = s;
    applyTheme(s.theme);

    // Quick bar pills
    el.formatPills.querySelectorAll('.pill').forEach((p) => {
      p.classList.toggle('active', p.dataset.format === s.format);
    });
    el.resPills.querySelectorAll('.pill').forEach((p) => {
      p.classList.toggle('active', p.dataset.res === s.maxResolution);
    });
    el.bitratePills.querySelectorAll('.pill').forEach((p) => {
      p.classList.toggle('active', p.dataset.bitrate === s.audioBitrate);
    });

    const isVideo = s.format === 'original' || s.format === 'mp4';
    el.resGroup.classList.toggle('hidden', !isVideo);
    el.bitrateGroup.classList.toggle('hidden', s.format !== 'mp3');

    el.concurrentChipVal.textContent = String(s.maxConcurrent);
    el.btnClipboardToggle.classList.toggle('active', Boolean(s.clipboardMonitor));
    el.btnClipboardToggle.title = `クリップボード監視 (${s.clipboardMonitor ? 'ON' : 'OFF'})`;

    // Drawer inputs
    el.setDownloadDir.value = s.downloadDir || '';
    el.setMaxConcurrent.value = String(s.maxConcurrent);
    el.setConcurrentVal.textContent = String(s.maxConcurrent);
    el.setPlaylistBehavior.value = s.playlistBehavior;
    el.setAutoStart.checked = Boolean(s.autoStart);
    el.setClipboardMonitor.checked = Boolean(s.clipboardMonitor);
    el.setClipboardAutoAdd.checked = Boolean(s.clipboardAutoAdd);
    el.setAudioBitrate.value = s.audioBitrate;
    el.setAutoSubfolder.checked = Boolean(s.autoSubfolder);
    el.setSkipDuplicates.checked = Boolean(s.skipDuplicates);
    el.setEmbedMetadata.checked = Boolean(s.embedMetadata);
    el.setEmbedThumbnail.checked = Boolean(s.embedThumbnail);
    el.setEmbedChapters.checked = Boolean(s.embedChapters);
    el.setEmbedSubs.checked = Boolean(s.embedSubs);
    el.setYtdlpChannel.value = s.ytdlpChannel || 'nightly';
    el.setSpeedLimit.value = s.speedLimit || '0';
    el.setPreventSleep.checked = Boolean(s.preventSleep);
    el.setCookiesBrowser.value = s.cookiesBrowser || 'none';
  }

  async function patchSetting(partial) {
    const updated = await api.updateSettings(partial);
    syncSettingsUI(updated);
  }

  async function refreshEngineStatus() {
    const st = await api.getEngineStatus();
    state.engineReady = st.ready;
    el.engineDot.classList.toggle('ready', st.ready);
    el.engineDot.title = st.ready
      ? `準備完了 (yt-dlp ${st.ytdlpVersion || ''})`
      : 'エンジン未準備';

    el.statYtdlp.textContent = st.ytdlpInstalled ? (st.ytdlpVersion || '導入済み') : '未導入';
    el.statDeno.textContent = st.denoInstalled ? (st.denoVersion || '導入済み') : '未導入';
    el.statFfmpeg.textContent = st.ffmpegInstalled ? '同梱済み (OK)' : '未検出';
  }

  // ---------------- Playlist Confirmation Modal ----------------
  function askPlaylistChoice(url) {
    return new Promise((resolve) => {
      el.modalUrlPreview.textContent = url;
      el.playlistModal.classList.remove('hidden');

      const cleanup = (choice) => {
        el.playlistModal.classList.add('hidden');
        el.btnModalCancel.onclick = null;
        el.btnModalSingle.onclick = null;
        el.btnModalPlaylist.onclick = null;
        resolve(choice);
      };

      el.btnModalCancel.onclick = () => cleanup('cancel');
      el.btnModalSingle.onclick = () => cleanup('single');
      el.btnModalPlaylist.onclick = () => cleanup('playlist');
    });
  }

  async function submitInputText(rawText) {
    const text = String(rawText || '').trim();
    if (!text) return;

    const analyzed = await api.analyzeInput(text);
    if (!analyzed.length) {
      toast('有効なURLが見つかりませんでした', true);
      return;
    }

    const behavior = state.settings?.playlistBehavior || 'ask';
    const entries = [];

    for (const item of analyzed) {
      if (item.kind === 'video-in-playlist') {
        if (behavior === 'single') {
          entries.push({ url: item.url, mode: 'single', stripPlaylist: true });
        } else if (behavior === 'playlist') {
          entries.push({ url: item.url, mode: 'playlist' });
        } else {
          const choice = await askPlaylistChoice(item.url);
          if (choice === 'cancel') continue;
          if (choice === 'single') {
            entries.push({ url: item.url, mode: 'single', stripPlaylist: true });
          } else {
            entries.push({ url: item.url, mode: 'playlist' });
          }
        }
      } else {
        entries.push({ url: item.url, mode: item.kind });
      }
    }

    if (!entries.length) return;

    el.urlInput.value = '';
    const res = await api.addUrls(entries, {
      format: state.settings.format,
      maxResolution: state.settings.maxResolution,
      audioBitrate: state.settings.audioBitrate,
    });

    if (!res.ok) {
      toast(res.error || '追加に失敗しました', true);
      return;
    }

    if (res.addedCount > 0) {
      toast(`${res.addedCount}件をキューに追加しました`);
    }
    if (res.errors && res.errors.length) {
      toast(res.errors[0], true);
    }
  }

  // ---------------- Virtual List Engine ----------------
  function computeFiltered() {
    const f = state.filter;
    if (f === 'all') {
      state.filtered = state.items;
    } else if (f === 'active') {
      state.filtered = state.items.filter((i) =>
        i.status === 'downloading' || i.status === 'merging' || i.status === 'queued' || i.status === 'paused'
      );
    } else if (f === 'done') {
      state.filtered = state.items.filter((i) => i.status === 'done' || i.status === 'skipped');
    } else if (f === 'error') {
      state.filtered = state.items.filter((i) => i.status === 'error');
    }
  }

  function updateStatsUI(stats) {
    state.stats = stats;
    el.cntAll.textContent = String(stats.total);
    el.cntActive.textContent = String(stats.active + stats.queued + stats.paused);
    el.cntDone.textContent = String(stats.done);
    el.cntError.textContent = String(stats.error);

    el.btnRetryFailed.classList.toggle('hidden', stats.error === 0);
    el.btnGlobalPause.classList.toggle('active-pause', Boolean(stats.globalPaused));
    el.globalPauseLabel.textContent = stats.globalPaused ? 'すべて再開' : '一時停止';
  }

  function buildRowHtml(item) {
    const isAudio = ['mp3', 'wav', 'flac', 'm4a'].includes(item.format);
    const pct = Math.round(item.progress || 0);
    const isWorking = item.status === 'downloading' || item.status === 'merging' || item.status === 'queued';
    const isDone = item.status === 'done' || item.status === 'skipped';

    const statusLine = item.status === 'error' && item.error
      ? `${item.statusText}: ${item.error}`
      : (item.statusText || '待機中');

    const metricParts = [];
    if (item.speed) metricParts.push(`<span>${escapeHtml(item.speed)}</span>`);
    if (item.eta) metricParts.push(`<span>ETA ${escapeHtml(item.eta)}</span>`);
    if (item.size) metricParts.push(`<span>${escapeHtml(item.size)}</span>`);
    metricParts.push(`<span class="pct">${pct}%</span>`);

    const primaryBtn = isDone
      ? `<button class="row-btn" data-act="open" title="ファイルを表示">
           <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
         </button>`
      : isWorking
      ? `<button class="row-btn" data-act="pause" title="一時停止">
           <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
         </button>`
      : `<button class="row-btn" data-act="resume" title="再開 / リトライ">
           <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>
         </button>`;

    const topBtn = item.status === 'queued'
      ? `<button class="row-btn" data-act="top" title="先頭に移動">
           <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>
         </button>`
      : '';

    return `
      <div class="queue-row" data-id="${escapeHtml(item.id)}" data-status="${escapeHtml(item.status)}">
        <div class="row-main">
          <div class="row-head">
            <div class="row-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</div>
            ${item.subfolder ? `<span class="row-folder-tag" title="${escapeHtml(item.subfolder)}">/${escapeHtml(item.subfolder)}</span>` : ''}
            <span class="row-badge${isAudio ? ' audio' : ''}">${escapeHtml(formatBadgeLabel(item))}</span>
          </div>
          <div class="row-progress-track">
            <div class="row-progress-fill" style="width:${pct}%"></div>
          </div>
          <div class="row-meta">
            <span class="row-status-text" title="${escapeHtml(statusLine)}">${escapeHtml(statusLine)}</span>
            <div class="row-metrics">${metricParts.join('')}</div>
          </div>
        </div>
        <div class="row-actions">
          ${topBtn}
          ${primaryBtn}
          <button class="row-btn del" data-act="remove" title="削除">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
      </div>
    `;
  }

  function renderVirtualList(force = false) {
    const total = state.filtered.length;
    el.queueEmpty.classList.toggle('hidden', total > 0);
    el.virtualSpacer.style.height = `${Math.max(0, total * ROW_HEIGHT + 12)}px`;

    if (total === 0) {
      el.virtualContent.innerHTML = '';
      state.renderRange = { start: -1, end: -1 };
      return;
    }

    const scrollTop = el.queueViewport.scrollTop;
    const viewHeight = el.queueViewport.clientHeight || 500;
    const start = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
    const end = Math.min(total, Math.ceil((scrollTop + viewHeight) / ROW_HEIGHT) + OVERSCAN);

    if (!force && start === state.renderRange.start && end === state.renderRange.end) {
      return;
    }

    state.renderRange = { start, end };
    el.virtualContent.style.transform = `translateY(${start * ROW_HEIGHT}px)`;

    let html = '';
    for (let i = start; i < end; i++) {
      html += buildRowHtml(state.filtered[i]);
    }
    el.virtualContent.innerHTML = html;
  }

  function patchVisibleRows(updates) {
    let filterMembershipChanged = false;

    for (const u of updates) {
      const existing = state.itemMap.get(u.id);
      if (!existing) continue;
      const prevStatus = existing.status;
      Object.assign(existing, u);

      if (state.filter !== 'all' && prevStatus !== existing.status) {
        filterMembershipChanged = true;
      }

      const row = el.virtualContent.querySelector(`.queue-row[data-id="${CSS.escape(u.id)}"]`);
      if (!row) continue;

      if (prevStatus !== existing.status) {
        // Re-render just this single row so action buttons swap cleanly
        const temp = document.createElement('div');
        temp.innerHTML = buildRowHtml(existing).trim();
        row.replaceWith(temp.firstElementChild);
      } else {
        const titleEl = row.querySelector('.row-title');
        if (titleEl && titleEl.textContent !== existing.title) {
          titleEl.textContent = existing.title;
          titleEl.title = existing.title;
        }
        const bar = row.querySelector('.row-progress-fill');
        if (bar) bar.style.width = `${Math.round(existing.progress || 0)}%`;

        const stEl = row.querySelector('.row-status-text');
        if (stEl) {
          const stText = existing.status === 'error' && existing.error
            ? `${existing.statusText}: ${existing.error}`
            : existing.statusText;
          stEl.textContent = stText;
        }
        const metricsEl = row.querySelector('.row-metrics');
        if (metricsEl) {
          const parts = [];
          if (existing.speed) parts.push(`<span>${escapeHtml(existing.speed)}</span>`);
          if (existing.eta) parts.push(`<span>ETA ${escapeHtml(existing.eta)}</span>`);
          if (existing.size) parts.push(`<span>${escapeHtml(existing.size)}</span>`);
          parts.push(`<span class="pct">${Math.round(existing.progress || 0)}%</span>`);
          metricsEl.innerHTML = parts.join('');
        }
      }
    }

    if (filterMembershipChanged) {
      computeFiltered();
      renderVirtualList(true);
    }
  }

  // ---------------- Drawer Controls ----------------
  function openDrawer(tabName) {
    el.drawerBackdrop.classList.remove('hidden');
    el.settingsDrawer.classList.add('open');
    el.settingsDrawer.setAttribute('aria-hidden', 'false');
    if (tabName) switchDrawerTab(tabName);
    refreshEngineStatus();
  }

  function closeDrawer() {
    el.drawerBackdrop.classList.add('hidden');
    el.settingsDrawer.classList.remove('open');
    el.settingsDrawer.setAttribute('aria-hidden', 'true');
  }

  function switchDrawerTab(tabName) {
    el.drawerTabs.querySelectorAll('.drawer-tab').forEach((t) => {
      t.classList.toggle('active', t.dataset.tab === tabName);
    });
    document.querySelectorAll('.tab-panel').forEach((p) => {
      p.classList.toggle('active', p.dataset.panel === tabName);
    });
  }

  // ---------------- Event Wiring ----------------
  function bindEvents() {
    // Platform setup
    if (api.platform === 'darwin') {
      document.body.classList.add('platform-mac');
    } else {
      el.winControls.classList.remove('hidden');
      el.btnWinMin.onclick = () => api.windowMinimize();
      el.btnWinMax.onclick = () => api.windowMaximize();
      el.btnWinClose.onclick = () => api.windowClose();
    }

    // Theme switching (Titlebar dots + Settings cards)
    document.querySelectorAll('[data-theme-pick]').forEach((btn) => {
      btn.addEventListener('click', () => patchSetting({ theme: btn.dataset.themePick }));
    });

    // Top actions
    el.btnClipboardToggle.onclick = () => {
      const next = !state.settings.clipboardMonitor;
      patchSetting({ clipboardMonitor: next });
      toast(`クリップボード監視を ${next ? 'ON' : 'OFF'} にしました`);
    };
    el.btnOpenFolder.onclick = () => api.openPath();
    el.btnOpenSettings.onclick = () => openDrawer();
    el.btnCloseSettings.onclick = closeDrawer;
    el.drawerBackdrop.onclick = closeDrawer;
    el.concurrentChip.onclick = () => openDrawer('general');

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeDrawer();
    });

    // URL input & add
    el.btnAdd.onclick = () => submitInputText(el.urlInput.value);
    el.urlInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitInputText(el.urlInput.value);
      }
    });
    el.btnPaste.onclick = async () => {
      const clip = await api.readClipboard();
      if (!clip) {
        toast('クリップボードが空です', true);
        return;
      }
      el.urlInput.value = clip;
      submitInputText(clip);
    };

    // Quick format / resolution / bitrate pills
    el.formatPills.addEventListener('click', (e) => {
      const pill = e.target.closest('.pill');
      if (!pill) return;
      patchSetting({ format: pill.dataset.format });
    });
    el.resPills.addEventListener('click', (e) => {
      const pill = e.target.closest('.pill');
      if (!pill) return;
      patchSetting({ maxResolution: pill.dataset.res });
    });
    el.bitratePills.addEventListener('click', (e) => {
      const pill = e.target.closest('.pill');
      if (!pill) return;
      patchSetting({ audioBitrate: pill.dataset.bitrate });
    });

    // Queue filter tabs
    el.filterTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('.filter-tab');
      if (!tab) return;
      state.filter = tab.dataset.filter;
      el.filterTabs.querySelectorAll('.filter-tab').forEach((t) => {
        t.classList.toggle('active', t === tab);
      });
      computeFiltered();
      el.queueViewport.scrollTop = 0;
      renderVirtualList(true);
    });

    // Queue global buttons
    el.btnGlobalPause.onclick = async () => {
      const stats = await api.toggleGlobalPause();
      updateStatsUI(stats);
    };
    el.btnRetryFailed.onclick = () => api.retryAllFailed();
    el.btnClearDone.onclick = () => api.clearCompleted();
    el.btnClearAll.onclick = () => {
      if (state.items.length > 0) api.clearAll();
    };

    // Virtual scroll handler (rAF throttled)
    let scrollScheduled = false;
    el.queueViewport.addEventListener('scroll', () => {
      if (!scrollScheduled) {
        scrollScheduled = true;
        requestAnimationFrame(() => {
          scrollScheduled = false;
          renderVirtualList(false);
        });
      }
    }, { passive: true });

    window.addEventListener('resize', () => renderVirtualList(true));

    // Row actions delegation
    el.virtualContent.addEventListener('click', (e) => {
      const btn = e.target.closest('.row-btn');
      if (!btn) return;
      const row = btn.closest('.queue-row');
      if (!row) return;
      const id = row.dataset.id;
      const act = btn.dataset.act;
      const item = state.itemMap.get(id);

      if (act === 'pause') api.pauseItem(id);
      else if (act === 'resume') api.resumeItem(id);
      else if (act === 'remove') api.removeItem(id);
      else if (act === 'top') api.prioritizeItem(id);
      else if (act === 'open') api.showItemInFolder(item?.filePath || '');
    });

    // Drawer tabs
    el.drawerTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('.drawer-tab');
      if (!tab) return;
      switchDrawerTab(tab.dataset.tab);
    });

    // Settings inputs
    el.btnBrowseDir.onclick = async () => {
      const dir = await api.chooseDirectory();
      if (dir) {
        el.setDownloadDir.value = dir;
        toast('保存先フォルダを変更しました');
      }
    };

    el.setMaxConcurrent.addEventListener('input', () => {
      el.setConcurrentVal.textContent = el.setMaxConcurrent.value;
    });
    el.setMaxConcurrent.addEventListener('change', () => {
      patchSetting({ maxConcurrent: Number(el.setMaxConcurrent.value) });
    });

    el.setPlaylistBehavior.onchange = () => patchSetting({ playlistBehavior: el.setPlaylistBehavior.value });
    el.setAutoStart.onchange = () => patchSetting({ autoStart: el.setAutoStart.checked });
    el.setClipboardMonitor.onchange = () => patchSetting({ clipboardMonitor: el.setClipboardMonitor.checked });
    el.setClipboardAutoAdd.onchange = () => patchSetting({ clipboardAutoAdd: el.setClipboardAutoAdd.checked });
    el.setAudioBitrate.onchange = () => patchSetting({ audioBitrate: el.setAudioBitrate.value });
    el.setAutoSubfolder.onchange = () => patchSetting({ autoSubfolder: el.setAutoSubfolder.checked });
    el.setSkipDuplicates.onchange = () => patchSetting({ skipDuplicates: el.setSkipDuplicates.checked });
    el.setEmbedMetadata.onchange = () => patchSetting({ embedMetadata: el.setEmbedMetadata.checked });
    el.setEmbedThumbnail.onchange = () => patchSetting({ embedThumbnail: el.setEmbedThumbnail.checked });
    el.setEmbedChapters.onchange = () => patchSetting({ embedChapters: el.setEmbedChapters.checked });
    el.setEmbedSubs.onchange = () => patchSetting({ embedSubs: el.setEmbedSubs.checked });
    el.setYtdlpChannel.onchange = () => patchSetting({ ytdlpChannel: el.setYtdlpChannel.value });
    el.setSpeedLimit.onchange = () => patchSetting({ speedLimit: el.setSpeedLimit.value });
    el.setPreventSleep.onchange = () => patchSetting({ preventSleep: el.setPreventSleep.checked });
    el.setCookiesBrowser.onchange = () => patchSetting({ cookiesBrowser: el.setCookiesBrowser.value });

    el.btnClearArchive.onclick = async () => {
      await api.clearArchive();
      toast('重複スキップ履歴をリセットしました');
    };

    el.btnUpdateEngine.onclick = async () => {
      el.btnUpdateEngine.disabled = true;
      const res = await api.updateEngine({ force: true, channel: el.setYtdlpChannel.value });
      el.btnUpdateEngine.disabled = false;
      if (res.ok) {
        toast('エンジンを最新バージョンに更新しました');
      } else {
        toast(res.error || '更新に失敗しました', true);
      }
      refreshEngineStatus();
    };

    // Main -> Renderer IPC events
    api.on('engine:progress', (p) => {
      if (p.stage === 'done') {
        el.engineBanner.classList.add('hidden');
        refreshEngineStatus();
      } else if (p.stage === 'error') {
        el.engineBannerText.textContent = p.text;
        el.engineBannerPct.textContent = 'ERR';
        toast(p.text, true);
      } else {
        el.engineBanner.classList.remove('hidden');
        el.engineBannerText.textContent = p.text;
        el.engineBannerPct.textContent = `${p.percent}%`;
        el.engineBannerBar.style.width = `${p.percent}%`;
      }
    });

    api.on('queue:resolving', ({ active, text }) => {
      el.resolvingPill.classList.toggle('hidden', !active);
      el.resolvingText.textContent = text || '解析中...';
    });

    api.on('queue:added', ({ items, stats }) => {
      for (const it of items) {
        state.items.push(it);
        state.itemMap.set(it.id, it);
      }
      updateStatsUI(stats);
      computeFiltered();
      renderVirtualList(true);
    });

    api.on('queue:batch-update', ({ updates, stats }) => {
      updateStatsUI(stats);
      patchVisibleRows(updates);
    });

    api.on('queue:sync', ({ items, stats }) => {
      state.items = items;
      state.itemMap.clear();
      for (const it of items) state.itemMap.set(it.id, it);
      updateStatsUI(stats);
      computeFiltered();
      renderVirtualList(true);
    });

    api.on('clipboard:url', ({ url, autoAdd }) => {
      if (autoAdd) {
        toast('クリップボードのURLを自動追加しました');
        submitInputText(url);
      } else {
        el.urlInput.value = url;
        el.urlInput.focus();
        toast('クリップボードからURLを検知しました');
      }
    });
  }

  // ---------------- Boot ----------------
  async function init() {
    bindEvents();
    const [settings, queueData] = await Promise.all([
      api.getSettings(),
      api.getQueue(),
    ]);
    syncSettingsUI(settings);

    state.items = queueData.items || [];
    state.itemMap.clear();
    for (const it of state.items) state.itemMap.set(it.id, it);

    updateStatsUI(queueData.stats);
    computeFiltered();
    renderVirtualList(true);
    refreshEngineStatus();
  }

  init();
})();
