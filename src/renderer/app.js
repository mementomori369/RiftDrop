(() => {
  'use strict';

  const api = window.riftApi;
  const i18n = window.RiftI18n;
  const t = (key, vars) => i18n.t(key, vars);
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
    engineStatus: null,
    renderRange: { start: -1, end: -1 },
    selectedIds: new Set(),
    lastSelectedId: null,
    updater: null,
    updateBannerVisible: false,
    promptedUpdateVersion: '',
    installModalDismissed: false,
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
    btnAppUpdate: $('btnAppUpdate'),
    updateAlertDot: $('updateAlertDot'),
    updateBanner: $('updateBanner'),
    updateBannerBadge: $('updateBannerBadge'),
    updateBannerText: $('updateBannerText'),
    updateBannerSub: $('updateBannerSub'),
    updateBannerPct: $('updateBannerPct'),
    updateBarTrack: $('updateBarTrack'),
    updateBannerBar: $('updateBannerBar'),
    btnUpdateDownload: $('btnUpdateDownload'),
    btnUpdateOpenFile: $('btnUpdateOpenFile'),
    btnUpdateShowFolder: $('btnUpdateShowFolder'),
    btnUpdateQuitNow: $('btnUpdateQuitNow'),
    updateInstallModal: $('updateInstallModal'),
    installModalBadge: $('installModalBadge'),
    installModalElapsed: $('installModalElapsed'),
    installModalTitle: $('installModalTitle'),
    installModalDesc: $('installModalDesc'),
    installProgressStage: $('installProgressStage'),
    installProgressPct: $('installProgressPct'),
    installProgressTrack: $('installProgressTrack'),
    installProgressBar: $('installProgressBar'),
    installStepsList: $('installStepsList'),
    installHintBox: $('installHintBox'),
    btnInstallShowFolder: $('btnInstallShowFolder'),
    btnInstallModalClose: $('btnInstallModalClose'),
    btnInstallQuitApp: $('btnInstallQuitApp'),
    btnUpdateCancel: $('btnUpdateCancel'),
    btnUpdateConfig: $('btnUpdateConfig'),
    btnUpdateDismiss: $('btnUpdateDismiss'),
    statAppVersion: $('statAppVersion'),
    statAppUpdate: $('statAppUpdate'),
    setUpdateServerUrl: $('setUpdateServerUrl'),
    btnSaveUpdateUrl: $('btnSaveUpdateUrl'),
    setAutoCheckUpdate: $('setAutoCheckUpdate'),
    statLastChecked: $('statLastChecked'),
    setUpdateSource: $('setUpdateSource'),
    conohaUrlBlock: $('conohaUrlBlock'),
    setAutoPromptUpdate: $('setAutoPromptUpdate'),
    updateModal: $('updateModal'),
    updateModalSource: $('updateModalSource'),
    updateModalDate: $('updateModalDate'),
    updateModalCurVer: $('updateModalCurVer'),
    updateModalNewVer: $('updateModalNewVer'),
    updateModalNotes: $('updateModalNotes'),
    btnUpdateModalSkip: $('btnUpdateModalSkip'),
    btnUpdateModalLater: $('btnUpdateModalLater'),
    btnUpdateModalDownload: $('btnUpdateModalDownload'),
    btnCheckAppUpdate: $('btnCheckAppUpdate'),
    btnOpenSettings: $('btnOpenSettings'),
    winControls: $('winControls'),
    btnWinMin: $('btnWinMin'),
    btnWinMax: $('btnWinMax'),
    btnWinClose: $('btnWinClose'),
    urlInputWrap: $('urlInputWrap'),
    urlInput: $('urlInput'),
    mainDownloadDir: $('mainDownloadDir'),
    btnQuickOpenDir: $('btnQuickOpenDir'),
    btnQuickChangeDir: $('btnQuickChangeDir'),
    langSwitch: $('langSwitch'),
    fontSizeGroup: $('fontSizeGroup'),
    cyberAlert: $('cyberAlert'),
    cyberAlertCode: $('cyberAlertCode'),
    cyberAlertMsg: $('cyberAlertMsg'),
    ambientAura: $('ambientAura'),
    dropOverlay: $('dropOverlay'),
    setMinimizeToTray: $('setMinimizeToTray'),
    setNotifyOnComplete: $('setNotifyOnComplete'),
    setSoundOnComplete: $('setSoundOnComplete'),
    btnTestSound: $('btnTestSound'),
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
    btnDeleteSelected: $('btnDeleteSelected'),
    deleteSelectedLabel: $('deleteSelectedLabel'),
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
    btnDiagnoseEngine: $('btnDiagnoseEngine'),
    btnOpenDebugLog: $('btnOpenDebugLog'),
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

  function toast(message, variant = false) {
    const div = document.createElement('div');
    const cls = variant === true || variant === 'error'
      ? ' error'
      : variant === 'complete'
      ? ' complete'
      : '';
    div.className = `toast${cls}`;
    div.textContent = message;
    el.toastContainer.appendChild(div);
    setTimeout(() => {
      div.style.opacity = '0';
      div.style.transition = 'opacity 0.25s';
      setTimeout(() => div.remove(), 260);
    }, 3000);
  }

  let audioCtx = null;
  function playCompletionChime() {
    try {
      const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCtor) return;
      if (!audioCtx) audioCtx = new AudioContextCtor();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const now = audioCtx.currentTime;
      const master = audioCtx.createGain();
      master.gain.setValueAtTime(0.15, now);
      master.connect(audioCtx.destination);

      // Sleek minimal 3-note neon glass arpeggio (E5 -> B5 -> E6)
      const notes = [
        { freq: 659.25, start: 0.0, dur: 0.36, type: 'sine', vol: 0.65 },
        { freq: 987.77, start: 0.095, dur: 0.42, type: 'sine', vol: 0.72 },
        { freq: 1318.51, start: 0.19, dur: 0.68, type: 'triangle', vol: 0.45 },
      ];

      for (const n of notes) {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = n.type;
        osc.frequency.setValueAtTime(n.freq, now + n.start);

        gain.gain.setValueAtTime(0.0001, now + n.start);
        gain.gain.exponentialRampToValueAtTime(n.vol, now + n.start + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

        osc.connect(gain);
        gain.connect(master);
        osc.start(now + n.start);
        osc.stop(now + n.start + n.dur + 0.03);
      }
    } catch (err) {
      console.warn('[RiftDrop] Chime playback skipped:', err);
    }
  }

  function triggerAuraCelebrate() {
    if (!el.ambientAura) return;
    el.ambientAura.classList.remove('pulse-celebrate');
    void el.ambientAura.offsetWidth;
    el.ambientAura.classList.add('pulse-celebrate');
    setTimeout(() => el.ambientAura.classList.remove('pulse-celebrate'), 1150);
  }

  function formatBytes(bytes) {
    const b = Number(bytes) || 0;
    if (b <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const idx = Math.min(units.length - 1, Math.floor(Math.log(b) / Math.log(1024)));
    const val = b / Math.pow(1024, idx);
    return `${val >= 100 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`;
  }

  function pruneSelection() {
    let changed = false;
    for (const id of Array.from(state.selectedIds)) {
      if (!state.itemMap.has(id)) {
        state.selectedIds.delete(id);
        changed = true;
      }
    }
    if (changed) updateDeleteButtonUI();
  }

  function updateDeleteButtonUI() {
    const count = state.selectedIds.size;
    if (el.deleteSelectedLabel) {
      el.deleteSelectedLabel.textContent = count > 0
        ? t('queue.deleteSelectedCount', { count })
        : t('queue.deleteSelected');
    }
    if (el.btnDeleteSelected) {
      el.btnDeleteSelected.classList.toggle('has-selection', count > 0);
    }
  }

  function formatUpdaterError(code) {
    if (code === 'NO_SERVER_URL') return t('update.errNoUrl');
    if (code === 'INVALID_MANIFEST_JSON' || code === 'INVALID_MANIFEST_VERSION') return t('update.errInvalidJson');
    if (code === 'NO_PLATFORM_FILE') return t('update.errNoFile');
    if (code === 'TIMEOUT') return t('update.errTimeout');
    if (code === 'CHECKSUM_MISMATCH') return t('update.errChecksum');
    if (code === 'FILE_NOT_FOUND') return t('update.errFileNotFound');
    return t('update.errGeneric', { detail: code || 'Unknown' });
  }

  function formatCheckedTime(ts) {
    if (!ts) return '—';
    try {
      const d = new Date(ts);
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `${hh}:${mm}`;
    } catch {
      return '—';
    }
  }

  function openUpdateModal(u) {
    if (!u || !u.latestVersion || !el.updateModal) return;
    const curVer = u.currentVersion || api.appVersion || '1.5.4';
    const isConoha = u.source !== 'github';
    const noteText = i18n.getLang() === 'en' ? (u.notesEn || u.notes) : (u.notes || u.notesEn);

    el.updateModalSource.textContent = isConoha ? 'CONOHA SERVER' : 'GITHUB RELEASES';
    el.updateModalDate.textContent = u.releaseDate || '';
    el.updateModalCurVer.textContent = `v${curVer}`;
    el.updateModalNewVer.textContent = `v${u.latestVersion}`;
    if (noteText) {
      el.updateModalNotes.textContent = noteText;
      el.updateModalNotes.classList.remove('hidden');
    } else {
      el.updateModalNotes.classList.add('hidden');
    }
    el.updateModal.classList.remove('hidden');
  }

  function closeUpdateModal() {
    if (el.updateModal) el.updateModal.classList.add('hidden');
  }

  function closeInstallModal() {
    state.installModalDismissed = true;
    if (el.updateInstallModal) el.updateInstallModal.classList.add('hidden');
  }

  function renderInstallModal(u) {
    if (!el.updateInstallModal || !u) return;
    const isInstalling = u.status === 'installing';
    const isLaunched = u.status === 'install-launched';
    if (!isInstalling && !isLaunched) {
      el.updateInstallModal.classList.add('hidden');
      return;
    }

    if (state.installModalDismissed) {
      el.updateInstallModal.classList.add('hidden');
      return;
    }

    const card = el.updateInstallModal.querySelector('.install-modal-card');
    const step = u.installStep || (isLaunched ? 'ready' : 'verifying');
    const pct = isLaunched ? 100 : Math.max(10, Math.min(99, u.installPercent || 18));
    const sec = u.installElapsedSec || 0;

    el.updateInstallModal.classList.remove('hidden');
    if (card) card.classList.toggle('is-ready', isLaunched);

    el.installModalBadge.textContent = isLaunched ? 'INSTALLER READY' : 'LAUNCHING INSTALLER';
    el.installModalElapsed.textContent = t('install.elapsed', { sec });
    el.installModalTitle.textContent = isLaunched ? t('install.titleReady') : t('install.titleLaunching');
    el.installModalDesc.textContent = isLaunched ? t('install.descReady') : t('install.descLaunching');

    if (step === 'verifying') el.installProgressStage.textContent = t('install.stageVerifying');
    else if (step === 'launching') el.installProgressStage.textContent = t('install.stageLaunching');
    else if (step === 'unpacking') el.installProgressStage.textContent = t('install.stageUnpacking');
    else el.installProgressStage.textContent = t('install.stageReady');

    el.installProgressPct.textContent = `${pct}%`;
    el.installProgressBar.style.width = `${pct}%`;
    el.installProgressTrack.classList.toggle('active', isInstalling);
    el.installHintBox.textContent = isLaunched ? t('install.hintReady') : t('install.hintWait');
    el.btnInstallQuitApp.classList.toggle('hidden', !isLaunched);

    const stepOrder = ['verifying', 'launching', 'ready'];
    const currentIdx = step === 'verifying' ? 0 : (step === 'launching' || step === 'unpacking') ? 1 : 2;
    el.installStepsList.querySelectorAll('.install-step').forEach((li) => {
      const idx = stepOrder.indexOf(li.dataset.step);
      li.classList.toggle('done', isLaunched ? idx <= 2 : idx < currentIdx);
      li.classList.toggle('active', !isLaunched && idx === currentIdx);
    });
  }

  function renderUpdaterUI(u, forceShow = false) {
    if (!u) return;
    state.updater = u;
    const curVer = u.currentVersion || api.appVersion || '1.5.4';
    const srcName = u.source === 'github' ? 'GitHub' : 'ConoHa';
    if (el.statAppVersion) el.statAppVersion.textContent = `v${curVer}`;
    if (el.statLastChecked) el.statLastChecked.textContent = formatCheckedTime(u.lastCheckedAt);

    const isChecking = u.status === 'checking';
    const isAvailable = u.status === 'available';
    const isDownloading = u.status === 'downloading';
    const isDownloaded = u.status === 'downloaded';
    const isInstalling = u.status === 'installing';
    const isLaunched = u.status === 'install-launched';
    const isUpToDate = u.status === 'up-to-date';
    const isError = u.status === 'error';

    if (el.btnAppUpdate) {
      el.btnAppUpdate.classList.toggle('spinning', isChecking || isDownloading || isInstalling);
      el.btnAppUpdate.classList.toggle('has-update', isAvailable || isDownloaded || isLaunched);
    }
    if (el.updateAlertDot) {
      el.updateAlertDot.classList.toggle('hidden', !(isAvailable || isDownloaded || isLaunched));
    }

    if (el.statAppUpdate) {
      if (isChecking) el.statAppUpdate.textContent = t('update.statusChecking');
      else if (isAvailable) el.statAppUpdate.textContent = t('update.statusAvailable', { ver: u.latestVersion, src: srcName });
      else if (isUpToDate) el.statAppUpdate.textContent = t('update.statusUpToDate', { src: srcName });
      else if (isDownloading) el.statAppUpdate.textContent = t('update.statusDownloading', { pct: u.percent || 0 });
      else if (isDownloaded) el.statAppUpdate.textContent = t('update.statusDownloaded');
      else if (isInstalling) el.statAppUpdate.textContent = t('update.statusInstalling', { pct: u.installPercent || 0 });
      else if (isLaunched) el.statAppUpdate.textContent = t('update.statusLaunched');
      else if (isError) el.statAppUpdate.textContent = t('update.statusError');
      else el.statAppUpdate.textContent = t('update.statusIdle');
    }

    renderInstallModal(u);

    // Auto-prompt update confirmation modal once per detected version when enabled
    if (isAvailable && u.latestVersion) {
      const skipped = state.settings?.skippedUpdateVersion || '';
      const autoPrompt = state.settings?.autoPromptUpdate !== false;
      const shouldPrompt =
        forceShow ||
        (autoPrompt && skipped !== u.latestVersion && state.promptedUpdateVersion !== u.latestVersion);
      if (shouldPrompt) {
        state.promptedUpdateVersion = u.latestVersion;
        openUpdateModal(u);
      }
    } else if (isDownloading || isDownloaded || isInstalling || isLaunched) {
      closeUpdateModal();
    }

    if (forceShow) {
      state.updateBannerVisible = true;
    } else if (u.silent && !isAvailable && !isDownloading && !isDownloaded && !isInstalling && !isLaunched) {
      return;
    } else if (u.status !== 'idle') {
      state.updateBannerVisible = true;
    }

    if (!state.updateBannerVisible || u.status === 'idle') {
      el.updateBanner.classList.add('hidden');
      return;
    }

    el.updateBanner.classList.remove('hidden');
    el.updateBanner.classList.toggle('is-error', isError);
    el.updateBanner.classList.toggle('is-done', isDownloaded || isLaunched || isUpToDate);

    el.btnUpdateDownload.classList.toggle('hidden', !isAvailable);
    el.btnUpdateOpenFile.classList.toggle('hidden', !(isDownloaded || isLaunched));
    el.btnUpdateOpenFile.textContent = isLaunched ? t('update.reopenInstaller') : t('update.openInstaller');
    el.btnUpdateOpenFile.disabled = isInstalling;
    el.btnUpdateShowFolder.classList.toggle('hidden', !(isDownloaded || isInstalling || isLaunched));
    el.btnUpdateQuitNow.classList.toggle('hidden', !isLaunched);
    el.btnUpdateCancel.classList.toggle('hidden', !isDownloading);
    el.btnUpdateConfig.classList.toggle('hidden', !isError);

    el.updateBarTrack.classList.toggle('indeterminate', isChecking);
    el.updateBarTrack.classList.toggle('shimmer', isInstalling);

    const noteText = i18n.getLang() === 'en' ? (u.notesEn || u.notes) : (u.notes || u.notesEn);

    if (isChecking) {
      el.updateBannerBadge.textContent = srcName.toUpperCase();
      el.updateBannerText.textContent = t('update.checking');
      el.updateBannerPct.textContent = '';
      el.updateBannerBar.style.width = '30%';
      el.updateBannerSub.classList.add('hidden');
    } else if (isAvailable) {
      el.updateBannerBadge.textContent = `${srcName.toUpperCase()} v${u.latestVersion}`;
      el.updateBannerText.textContent = t('update.available', { ver: u.latestVersion, cur: curVer });
      el.updateBannerPct.textContent = 'NEW';
      el.updateBannerBar.style.width = '100%';
      if (noteText) {
        el.updateBannerSub.textContent = noteText;
        el.updateBannerSub.classList.remove('hidden');
      } else {
        el.updateBannerSub.classList.add('hidden');
      }
    } else if (isDownloading) {
      const pct = Math.max(0, Math.min(100, u.percent || 0));
      const detailParts = [];
      if (u.totalBytes > 0) {
        detailParts.push(`${formatBytes(u.transferredBytes)} / ${formatBytes(u.totalBytes)}`);
      } else if (u.transferredBytes > 0) {
        detailParts.push(formatBytes(u.transferredBytes));
      }
      if (u.speedBps > 0) {
        detailParts.push(`${formatBytes(u.speedBps)}/s`);
      }
      el.updateBannerBadge.textContent = srcName.toUpperCase();
      el.updateBannerText.textContent = t('update.downloading', {
        ver: u.latestVersion,
        progress: detailParts.length ? `(${detailParts.join(' · ')})` : '',
      }).trim();
      el.updateBannerPct.textContent = `${pct}%`;
      el.updateBannerBar.style.width = `${Math.max(2, pct)}%`;
      el.updateBannerSub.classList.add('hidden');
    } else if (isDownloaded) {
      el.updateBannerBadge.textContent = 'READY';
      el.updateBannerText.textContent = t('update.downloaded', { ver: u.latestVersion });
      el.updateBannerPct.textContent = '100%';
      el.updateBannerBar.style.width = '100%';
      if (u.downloadedPath) {
        el.updateBannerSub.textContent = u.downloadedPath;
        el.updateBannerSub.classList.remove('hidden');
      } else {
        el.updateBannerSub.classList.add('hidden');
      }
    } else if (isInstalling) {
      const pct = Math.max(10, Math.min(99, u.installPercent || 18));
      const sec = u.installElapsedSec || 0;
      const step = u.installStep || 'launching';
      el.updateBannerBadge.textContent = 'INSTALL';
      if (step === 'verifying') {
        el.updateBannerText.textContent = t('update.installingVerifying');
      } else if (step === 'unpacking') {
        el.updateBannerText.textContent = t('update.installingUnpacking', { sec });
      } else {
        el.updateBannerText.textContent = t('update.installingLaunching', { sec });
      }
      el.updateBannerPct.textContent = `${pct}%`;
      el.updateBannerBar.style.width = `${pct}%`;
      el.updateBannerSub.textContent = t('install.hintWait');
      el.updateBannerSub.classList.remove('hidden');
    } else if (isLaunched) {
      el.updateBannerBadge.textContent = 'LAUNCHED';
      el.updateBannerText.textContent = t('update.installLaunched', { ver: u.latestVersion });
      el.updateBannerPct.textContent = '100%';
      el.updateBannerBar.style.width = '100%';
      el.updateBannerSub.textContent = t('install.hintReady');
      el.updateBannerSub.classList.remove('hidden');
    } else if (isUpToDate) {
      el.updateBannerBadge.textContent = 'LATEST';
      el.updateBannerText.textContent = t('update.upToDate', { cur: curVer, src: srcName });
      el.updateBannerPct.textContent = '100%';
      el.updateBannerBar.style.width = '100%';
      el.updateBannerSub.classList.add('hidden');
    } else if (isError) {
      el.updateBannerBadge.textContent = 'ERROR';
      el.updateBannerText.textContent = formatUpdaterError(u.error);
      el.updateBannerPct.textContent = '';
      el.updateBannerBar.style.width = '100%';
      el.updateBannerSub.classList.add('hidden');
    }
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme || 'cyan');
    document.querySelectorAll('[data-theme-pick]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.themePick === theme);
    });
  }

  function applyFontSize(size) {
    const valid = ['sm', 'md', 'lg', 'xl'].includes(size) ? size : 'md';
    document.documentElement.setAttribute('data-font', valid);
    document.querySelectorAll('[data-font-pick]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.fontPick === valid);
    });
  }

  function applyLanguage(lang, animate = false) {
    const prev = i18n.getLang();
    const resolved = i18n.setLang(lang);
    if (el.langSwitch) {
      el.langSwitch.setAttribute('data-lang', resolved);
      if (animate) {
        el.langSwitch.classList.remove('flash');
        void el.langSwitch.offsetWidth;
        el.langSwitch.classList.add('flash');
      }
    }
    document.querySelectorAll('[data-lang-pick]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.langPick === resolved);
    });

    i18n.applyDomTranslations();

    if (animate && prev !== resolved) {
      document.body.classList.remove('lang-morph');
      void document.body.offsetWidth;
      document.body.classList.add('lang-morph');
      setTimeout(() => document.body.classList.remove('lang-morph'), 260);
    }

    // Re-sync dynamic texts immediately
    if (state.settings) {
      el.btnClipboardToggle.title = state.settings.clipboardMonitor
        ? t('clipboard.titleOn')
        : t('clipboard.titleOff');
      if (el.mainDownloadDir && state.settings.downloadDir) {
        el.mainDownloadDir.textContent = state.settings.downloadDir;
      }
    }
    updateStatsUI(state.stats);
    updateDeleteButtonUI();
    if (state.updater) renderUpdaterUI(state.updater, false);
    renderVirtualList(true);
    if (state.engineStatus) renderEngineStatusUI(state.engineStatus);
  }

  let cyberAlertTimer = null;
  function showCyberWarning(message, code = 'INVALID_SIGNAL // LINK REQUIRED') {
    if (cyberAlertTimer) clearTimeout(cyberAlertTimer);
    el.cyberAlertCode.textContent = code;
    el.cyberAlertMsg.textContent = message;
    el.cyberAlert.classList.remove('hidden', 'closing');
    void el.cyberAlert.offsetWidth;

    el.urlInputWrap.classList.remove('shake-error');
    void el.urlInputWrap.offsetWidth;
    el.urlInputWrap.classList.add('shake-error');

    cyberAlertTimer = setTimeout(() => {
      el.cyberAlert.classList.add('closing');
      setTimeout(() => {
        el.cyberAlert.classList.add('hidden');
        el.cyberAlert.classList.remove('closing');
      }, 240);
    }, 2600);
  }

  function formatBadgeLabel(item) {
    const fmt = (item.format || 'original').toUpperCase();
    if (fmt === 'MP3') return `MP3 ${(item.audioBitrate || '320K').replace('K', 'k')}`;
    if (fmt === 'ORIGINAL' || fmt === 'MP4') {
      const label = fmt === 'ORIGINAL' ? t('badge.original') : fmt;
      if (item.maxResolution && item.maxResolution !== 'best') {
        const r = item.maxResolution === '2160' ? '4K' : `${item.maxResolution}p`;
        return `${label} · ${r}`;
      }
      return label;
    }
    return fmt;
  }

  // ---------------- Settings UI Sync ----------------
  function syncSettingsUI(s) {
    state.settings = s;
    const prevLang = i18n.getLang();
    const nextLang = s.language === 'en' ? 'en' : 'ja';
    applyTheme(s.theme);
    applyFontSize(s.fontSize || 'md');
    if (el.mainDownloadDir) el.mainDownloadDir.textContent = s.downloadDir || '';
    if (prevLang !== nextLang || el.langSwitch?.getAttribute('data-lang') !== nextLang) {
      applyLanguage(nextLang, false);
    } else {
      i18n.applyDomTranslations();
      if (el.mainDownloadDir && s.downloadDir) el.mainDownloadDir.textContent = s.downloadDir;
    }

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
    el.btnClipboardToggle.title = s.clipboardMonitor ? t('clipboard.titleOn') : t('clipboard.titleOff');

    // Drawer inputs
    el.setDownloadDir.value = s.downloadDir || '';
    el.setMaxConcurrent.value = String(s.maxConcurrent);
    el.setConcurrentVal.textContent = String(s.maxConcurrent);
    el.setPlaylistBehavior.value = s.playlistBehavior;
    el.setAutoStart.checked = Boolean(s.autoStart);
    el.setClipboardMonitor.checked = Boolean(s.clipboardMonitor);
    el.setClipboardAutoAdd.checked = Boolean(s.clipboardAutoAdd);
    el.setMinimizeToTray.checked = Boolean(s.minimizeToTray);
    el.setNotifyOnComplete.checked = Boolean(s.notifyOnComplete);
    el.setSoundOnComplete.checked = Boolean(s.soundOnComplete);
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
    if (el.setUpdateSource) el.setUpdateSource.value = s.updateSource || 'conoha-first';
    if (el.conohaUrlBlock) el.conohaUrlBlock.classList.toggle('hidden', s.updateSource === 'github');
    if (el.setUpdateServerUrl) el.setUpdateServerUrl.value = s.updateServerUrl || '';
    if (el.setAutoCheckUpdate) el.setAutoCheckUpdate.checked = Boolean(s.autoCheckUpdate);
    if (el.setAutoPromptUpdate) el.setAutoPromptUpdate.checked = s.autoPromptUpdate !== false;
  }

  async function patchSetting(partial) {
    const updated = await api.updateSettings(partial);
    syncSettingsUI(updated);
  }

  function renderEngineStatusUI(st) {
    if (!st) return;
    state.engineStatus = st;
    state.engineReady = st.ready;
    el.engineDot.classList.toggle('ready', st.ready);
    el.engineDot.title = st.ready
      ? t('engine.ready', { ver: st.ytdlpVersion || '' }).trim()
      : t('engine.notReady');

    el.statYtdlp.textContent = st.ytdlpInstalled ? (st.ytdlpVersion || t('engine.installed')) : t('engine.notInstalled');
    el.statDeno.textContent = st.denoInstalled ? (st.denoVersion || t('engine.installed')) : t('engine.notInstalled');
    el.statFfmpeg.textContent = st.ffmpegInstalled ? t('engine.bundledOk') : t('engine.notFound');
  }

  async function refreshEngineStatus() {
    const st = await api.getEngineStatus();
    renderEngineStatusUI(st);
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
      showCyberWarning(t('alert.invalidUrl'), 'INVALID_SIGNAL // NOT A URL');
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
      toast(res.error || t('toast.addFailed'), true);
      return;
    }

    if (res.addedCount > 0) {
      toast(t('toast.addedCount', { count: res.addedCount }));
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
    el.globalPauseLabel.textContent = stats.globalPaused ? t('queue.resumeAll') : t('queue.pause');
  }

  function buildRowHtml(item) {
    const isAudio = ['mp3', 'wav', 'flac', 'm4a'].includes(item.format);
    const pct = Math.round(item.progress || 0);
    const isWorking = item.status === 'downloading' || item.status === 'merging' || item.status === 'queued';
    const isDone = item.status === 'done' || item.status === 'skipped';

    const translatedStatus = i18n.translateDynamicStatus(item.statusText, item.status);
    const statusLine = item.status === 'error' && item.error
      ? `${translatedStatus}: ${item.error}`
      : translatedStatus;

    const metricParts = [];
    if (item.speed) metricParts.push(`<span>${escapeHtml(item.speed)}</span>`);
    if (item.eta) metricParts.push(`<span>ETA ${escapeHtml(item.eta)}</span>`);
    if (item.size) metricParts.push(`<span>${escapeHtml(item.size)}</span>`);
    metricParts.push(`<span class="pct">${pct}%</span>`);

    const primaryBtn = isDone
      ? `<button class="row-btn" data-act="open" title="${escapeHtml(t('row.openFile'))}">
           <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
         </button>`
      : isWorking
      ? `<button class="row-btn" data-act="pause" title="${escapeHtml(t('row.pause'))}">
           <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
         </button>`
      : `<button class="row-btn" data-act="resume" title="${escapeHtml(t('row.resume'))}">
           <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>
         </button>`;

    const topBtn = item.status === 'queued'
      ? `<button class="row-btn" data-act="top" title="${escapeHtml(t('row.moveTop'))}">
           <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>
         </button>`
      : '';

    const isSelected = state.selectedIds.has(item.id);
    return `
      <div class="queue-row${isSelected ? ' selected' : ''}" data-id="${escapeHtml(item.id)}" data-status="${escapeHtml(item.status)}">
        <span class="row-select-check" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
        </span>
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
          <button class="row-btn del" data-act="remove" title="${escapeHtml(t('row.remove'))}">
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
          const localizedSt = i18n.translateDynamicStatus(existing.statusText, existing.status);
          const stText = existing.status === 'error' && existing.error
            ? `${localizedSt}: ${existing.error}`
            : localizedSt;
          stEl.textContent = stText;
          stEl.title = stText;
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

    // Cyber-minimal JP / EN language switching (Titlebar + Settings cards)
    const switchLanguageTo = async (nextLang) => {
      const normalized = nextLang === 'en' ? 'en' : 'ja';
      if (i18n.getLang() === normalized) return;
      applyLanguage(normalized, true);
      await patchSetting({ language: normalized });
      toast(t('toast.langSwitched'));
    };

    if (el.langSwitch) {
      el.langSwitch.addEventListener('click', () => {
        const nextLang = i18n.getLang() === 'ja' ? 'en' : 'ja';
        switchLanguageTo(nextLang);
      });
    }

    document.querySelectorAll('[data-lang-pick]').forEach((btn) => {
      btn.addEventListener('click', () => switchLanguageTo(btn.dataset.langPick));
    });

    // 4-step font size switching
    document.querySelectorAll('[data-font-pick]').forEach((btn) => {
      btn.addEventListener('click', () => patchSetting({ fontSize: btn.dataset.fontPick }));
    });

    // Main screen download folder open & change
    el.btnQuickOpenDir.onclick = () => api.openPath();
    el.btnQuickChangeDir.onclick = async () => {
      const dir = await api.chooseDirectory();
      if (dir) {
        el.mainDownloadDir.textContent = dir;
        el.setDownloadDir.value = dir;
        el.mainDownloadDir.textContent = dir;
        toast(t('toast.dirChanged'));
      }
    };

    // Top actions
    el.btnClipboardToggle.onclick = () => {
      const next = !state.settings.clipboardMonitor;
      patchSetting({ clipboardMonitor: next });
      toast(t('toast.clipMonChanged', { state: next ? 'ON' : 'OFF' }));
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
    el.btnAdd.onclick = async () => {
      let val = el.urlInput.value.trim();
      if (!val) {
        const clip = await api.readClipboard();
        if (!clip) {
          showCyberWarning(t('alert.emptyClipboard'), 'EMPTY_BUFFER // NO LINK');
          return;
        }
        el.urlInput.value = clip;
        val = clip;
      }
      submitInputText(val);
    };
    el.urlInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitInputText(el.urlInput.value);
      }
    });
    el.btnPaste.onclick = async () => {
      const clip = await api.readClipboard();
      if (!clip) {
        showCyberWarning(t('alert.emptyClipboard'), 'EMPTY_BUFFER // NO LINK');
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
    el.btnDeleteSelected.onclick = async () => {
      const ids = Array.from(state.selectedIds);
      if (!ids.length) {
        toast(t('toast.selectToDelete'));
        return;
      }
      const removed = await api.removeItems(ids);
      state.selectedIds.clear();
      state.lastSelectedId = null;
      updateDeleteButtonUI();
      if (removed > 0) {
        toast(t('toast.deletedSelected', { count: removed }));
      }
    };
    el.btnClearAll.onclick = () => {
      if (state.items.length > 0) {
        state.selectedIds.clear();
        state.lastSelectedId = null;
        updateDeleteButtonUI();
        api.clearAll();
        toast(t('toast.deletedAll'));
      }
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

    // Row actions delegation & row click selection
    el.virtualContent.addEventListener('click', (e) => {
      const row = e.target.closest('.queue-row');
      if (!row) return;
      const id = row.dataset.id;
      const btn = e.target.closest('.row-btn');

      if (btn) {
        const act = btn.dataset.act;
        const item = state.itemMap.get(id);
        if (act === 'pause') api.pauseItem(id);
        else if (act === 'resume') api.resumeItem(id);
        else if (act === 'remove') {
          state.selectedIds.delete(id);
          updateDeleteButtonUI();
          api.removeItem(id);
        }
        else if (act === 'top') api.prioritizeItem(id);
        else if (act === 'open') api.showItemInFolder(item?.filePath || '');
        return;
      }

      // Click row to toggle selection (Shift-click selects range)
      if (e.shiftKey && state.lastSelectedId) {
        const idxA = state.filtered.findIndex((it) => it.id === state.lastSelectedId);
        const idxB = state.filtered.findIndex((it) => it.id === id);
        if (idxA !== -1 && idxB !== -1) {
          const [lo, hi] = idxA < idxB ? [idxA, idxB] : [idxB, idxA];
          for (let k = lo; k <= hi; k++) {
            state.selectedIds.add(state.filtered[k].id);
          }
          renderVirtualList(true);
          updateDeleteButtonUI();
          return;
        }
      }

      if (state.selectedIds.has(id)) {
        state.selectedIds.delete(id);
        row.classList.remove('selected');
      } else {
        state.selectedIds.add(id);
        row.classList.add('selected');
      }
      state.lastSelectedId = id;
      updateDeleteButtonUI();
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
        el.mainDownloadDir.textContent = dir;
        toast(t('toast.dirChanged'));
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
    el.setMinimizeToTray.onchange = () => patchSetting({ minimizeToTray: el.setMinimizeToTray.checked });
    el.setNotifyOnComplete.onchange = () => patchSetting({ notifyOnComplete: el.setNotifyOnComplete.checked });
    el.setSoundOnComplete.onchange = () => patchSetting({ soundOnComplete: el.setSoundOnComplete.checked });
    el.btnTestSound.onclick = () => {
      playCompletionChime();
      triggerAuraCelebrate();
    };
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
      toast(t('toast.archiveCleared'));
    };

    el.btnUpdateEngine.onclick = async () => {
      el.btnUpdateEngine.disabled = true;
      const res = await api.updateEngine({ force: true, channel: el.setYtdlpChannel.value });
      el.btnUpdateEngine.disabled = false;
      if (res.ok) {
        toast(t('toast.engineUpdated'));
      } else {
        toast(res.error || t('toast.engineUpdateFailed'), true);
      }
      refreshEngineStatus();
    };

    el.btnDiagnoseEngine.onclick = async () => {
      el.btnDiagnoseEngine.disabled = true;
      try {
        const rep = await api.diagnoseEngine();
        if (rep && rep.ok) {
          toast(t('toast.diagOk', { yt: rep.ytdlpVersion || 'OK' }), 'complete');
        } else {
          toast(t('toast.diagFail'), true);
        }
      } finally {
        el.btnDiagnoseEngine.disabled = false;
      }
      refreshEngineStatus();
    };

    el.btnOpenDebugLog.onclick = async () => {
      const res = await api.openDebugLog();
      if (!res || !res.ok) {
        toast(t('toast.logNotFound'));
      }
    };

    // App Self-Updater (ConoHa Server)
    const triggerAppUpdateCheck = async () => {
      state.updateBannerVisible = true;
      const cur = await api.getUpdaterState();
      if (cur && (cur.status === 'downloading' || cur.status === 'downloaded' || cur.status === 'installing' || cur.status === 'install-launched')) {
        state.installModalDismissed = false;
        renderUpdaterUI(cur, true);
        return;
      }
      const st = await api.checkAppUpdate({ silent: false });
      renderUpdaterUI(st, true);
    };

    el.btnAppUpdate.onclick = triggerAppUpdateCheck;
    el.btnCheckAppUpdate.onclick = triggerAppUpdateCheck;

    el.btnUpdateDownload.onclick = async () => {
      state.updateBannerVisible = true;
      await api.downloadAppUpdate();
    };
    el.btnUpdateCancel.onclick = async () => {
      await api.cancelAppUpdate();
    };
    el.btnUpdateOpenFile.onclick = async () => {
      state.installModalDismissed = false;
      state.updateBannerVisible = true;
      await api.openAppUpdate();
    };
    el.btnUpdateShowFolder.onclick = () => api.openUpdateFolder();
    el.btnUpdateQuitNow.onclick = () => api.quitForUpdateInstall();
    el.btnInstallShowFolder.onclick = () => api.openUpdateFolder();
    el.btnInstallModalClose.onclick = () => closeInstallModal();
    el.btnInstallQuitApp.onclick = () => api.quitForUpdateInstall();
    el.btnUpdateConfig.onclick = () => {
      openDrawer('engine');
      setTimeout(() => el.setUpdateServerUrl && el.setUpdateServerUrl.focus(), 180);
    };
    el.btnUpdateDismiss.onclick = () => {
      state.updateBannerVisible = false;
      el.updateBanner.classList.add('hidden');
    };

    const saveUpdateServerUrl = async () => {
      const val = (el.setUpdateServerUrl.value || '').trim();
      await patchSetting({ updateServerUrl: val });
      toast(t('toast.updateUrlSaved'));
      await triggerAppUpdateCheck();
    };
    el.btnSaveUpdateUrl.onclick = saveUpdateServerUrl;
    el.setUpdateServerUrl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveUpdateServerUrl();
      }
    });
    el.setUpdateSource.onchange = () => patchSetting({ updateSource: el.setUpdateSource.value });
    el.setAutoCheckUpdate.onchange = () => patchSetting({ autoCheckUpdate: el.setAutoCheckUpdate.checked });
    el.setAutoPromptUpdate.onchange = () => patchSetting({ autoPromptUpdate: el.setAutoPromptUpdate.checked });

    // Update Confirmation Modal actions
    el.btnUpdateModalLater.onclick = () => closeUpdateModal();
    el.btnUpdateModalSkip.onclick = async () => {
      const ver = state.updater?.latestVersion || '';
      closeUpdateModal();
      if (ver) {
        await patchSetting({ skippedUpdateVersion: ver });
        toast(t('toast.updateSkipped', { ver }));
      }
    };
    el.btnUpdateModalDownload.onclick = async () => {
      closeUpdateModal();
      state.updateBannerVisible = true;
      await api.downloadAppUpdate();
    };

    // Main -> Renderer IPC events
    api.on('updater:status', (u) => {
      renderUpdaterUI(u, false);
    });
    api.on('tray:check-update', async (payload) => {
      if (payload && payload.openModalOnly && state.updater && state.updater.status === 'available') {
        openUpdateModal(state.updater);
        return;
      }
      await triggerAppUpdateCheck();
    });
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
      el.resolvingText.textContent = i18n.translateResolvingText(text);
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
        toast(t('toast.clipAutoAdded'));
        submitInputText(url);
      } else {
        el.urlInput.value = url;
        el.urlInput.focus();
        toast(t('toast.clipDetected'));
      }
    });

    api.on('tray:quick-paste', async () => {
      const clip = await api.readClipboard();
      if (!clip) {
        showCyberWarning(t('alert.emptyClipboard'), 'EMPTY_BUFFER // NO LINK');
        return;
      }
      el.urlInput.value = clip;
      submitInputText(clip);
    });

    api.on('queue:all-completed', (summary) => {
      const okCount = Number(summary?.succeeded) || 0;
      const failCount = Number(summary?.failed) || 0;
      const skipCount = Number(summary?.skipped) || 0;

      if (okCount === 0 && failCount > 0) {
        const errDetail = summary?.lastError || 'エラー詳細を確認してください';
        toast(t('toast.allFailed', { fail: failCount, err: errDetail }), true);
        return;
      }

      if (okCount === 0 && skipCount > 0) {
        toast(t('toast.allSkipped', { skip: skipCount }));
        return;
      }

      if (okCount > 0) {
        triggerAuraCelebrate();
        if (state.settings?.soundOnComplete) {
          playCompletionChime();
        }
        const msg = failCount > 0
          ? t('toast.allDonePartial', { ok: okCount, fail: failCount })
          : t('toast.allDone', { ok: okCount });
        toast(msg, 'complete');
      }
    });

    // Full-Window Drag & Drop (Links, URLs, .txt / .webloc / .url files)
    let dragDepth = 0;
    const hideDropOverlay = () => {
      dragDepth = 0;
      el.dropOverlay.classList.add('hidden');
      el.dropOverlay.setAttribute('aria-hidden', 'true');
    };

    window.addEventListener('dragenter', (e) => {
      e.preventDefault();
      dragDepth += 1;
      el.dropOverlay.classList.remove('hidden');
      el.dropOverlay.setAttribute('aria-hidden', 'false');
    });

    window.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    });

    window.addEventListener('dragleave', (e) => {
      e.preventDefault();
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) hideDropOverlay();
    });

    window.addEventListener('drop', async (e) => {
      e.preventDefault();
      hideDropOverlay();

      const dt = e.dataTransfer;
      if (!dt) return;

      const collected = [];
      const uriList = dt.getData('text/uri-list') || '';
      const plain = dt.getData('text/plain') || '';
      if (uriList) collected.push(uriList);
      if (plain) collected.push(plain);

      if (dt.files && dt.files.length > 0) {
        for (const file of Array.from(dt.files)) {
          if (file.size <= 2 * 1024 * 1024) {
            try {
              const text = await file.text();
              const matches = text.match(/https?:\/\/[^\s"'<>]+/gi);
              if (matches && matches.length) {
                collected.push(matches.join('\n'));
              }
            } catch (_) {}
          }
        }
      }

      const combined = collected.join('\n').trim();
      if (!combined) {
        showCyberWarning(t('alert.dropNoUrl'), 'DROP_REJECTED // NO URL');
        return;
      }

      submitInputText(combined);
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
    updateDeleteButtonUI();
    computeFiltered();
    renderVirtualList(true);
    refreshEngineStatus();
    try {
      const updaterState = await api.getUpdaterState();
      renderUpdaterUI(updaterState, false);
    } catch (err) {
      console.warn('[RiftDrop] Updater state init skipped:', err);
    }
  }

  init();
})();
