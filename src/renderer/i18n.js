(() => {
  'use strict';

  const DICT = {
    ja: {
      // Titlebar
      'engine.statusTitle': 'エンジン状態',
      'engine.ready': '準備完了 (yt-dlp {ver})',
      'engine.notReady': 'エンジン未準備',
      'resolving.default': '解析中...',
      'theme.switcherTitle': '蛍光キーカラー切替（10色）',
      'lang.switcherTitle': '言語切替 (日本語 / English)',
      'font.switcherTitle': '文字サイズ切替',
      'font.sm': '小',
      'font.md': '中',
      'font.lg': '大',
      'font.xl': '特大',
      'clipboard.titleOn': 'クリップボード監視 (ON)',
      'clipboard.titleOff': 'クリップボード監視 (OFF)',
      'folder.openTitle': '保存先フォルダを開く',
      'settings.openTitle': '設定',
      'win.min': '最小化',
      'win.max': '最大化',
      'win.close': '閉じる',

      // Engine Banner
      'engine.preparing': 'エンジンを準備中...',

      // Input Deck
      'input.placeholder': 'URLを貼り付け、または空のまま「キュー追加」でクリップボードから自動投入',
      'input.pasteBtn': 'ダウンロード',
      'input.pasteTitle': 'クリップボードのリンクを貼り付けてダウンロード開始',
      'input.addBtn': 'キュー追加',
      'saveDir.label': '保存先',
      'saveDir.loading': '読み込み中...',
      'saveDir.openTitle': 'クリックで保存先フォルダを開く',
      'saveDir.changeBtn': 'フォルダ変更',
      'saveDir.changeTitle': '保存先フォルダを変更',
      'quick.output': '出力',
      'quick.fmtOriginal': 'オリジナル',
      'badge.original': 'オリジナル',
      'quick.mp4Compat': 'MP4互換',
      'quick.quality': '画質',
      'quick.resOriginal': 'オリジナル',
      'quick.audioQuality': '音質',
      'quick.concurrent': '同時',
      'quick.concurrentTitle': '同時ダウンロード数を変更',

      // Queue Toolbar
      'filter.all': 'すべて',
      'filter.active': '進行・待機',
      'filter.done': '完了',
      'filter.error': '失敗',
      'queue.pauseAllTitle': '全体のダウンロードを一時停止 / 再開',
      'queue.pause': '一時停止',
      'queue.resumeAll': 'すべて再開',
      'queue.retryFailed': '失敗リトライ',
      'queue.deleteSelected': '削除',
      'queue.deleteSelectedCount': '削除 ({count})',
      'queue.deleteSelectedTitle': '選択した項目を削除（行をクリックして選択）',
      'queue.deleteAll': '全て削除',

      // Empty State
      'empty.title': 'キューは空です',
      'empty.sub': 'リンクをコピーして「キュー追加」を押すか、URL・テキストファイルをここへドラッグ＆ドロップしてください。',

      // Queue Row Actions & Status
      'row.openFile': 'ファイルを表示',
      'row.pause': '一時停止',
      'row.resume': '再開 / リトライ',
      'row.moveTop': '先頭に移動',
      'row.remove': '削除',
      'status.queued': '待機中',
      'status.connecting': '接続中...',
      'status.downloading': 'ダウンロード中',
      'status.merging': '結合・変換中...',
      'status.postprocess': '後処理・結合中...',
      'status.paused': '一時停止中',
      'status.skipped': '重複スキップ済み',
      'status.done': '完了',
      'status.error': '失敗',
      'status.spawnError': '起動エラー',

      // Settings Drawer
      'settings.title': '設定',
      'settings.close': '閉じる',
      'tab.general': '基本',
      'tab.quality': '品質・整理',
      'tab.engine': '更新・エンジン',

      'set.language': '表示言語 / Language',
      'set.downloadDir': '保存先フォルダ（いつでも変更可能）',
      'set.browse': '変更',
      'set.maxConcurrent': '同時ダウンロード数',
      'set.concurrentMid': '5 (標準)',
      'set.themeColor': '蛍光キーカラー（10バリエーション）',
      'set.playlistBehavior': 'プレイリスト付きURLの扱い',
      'opt.playlistAsk': '毎回確認する（単一 or プレイリスト）',
      'opt.playlistSingle': '常にその動画のみ',
      'opt.playlistAll': '常にプレイリスト全体',
      'set.autoStartTitle': '追加時に自動でダウンロード開始',
      'set.autoStartDesc': 'OFFにすると手動で開始するまで待機します',
      'set.clipMonTitle': 'クリップボードURL監視',
      'set.clipMonDesc': 'コピーした動画URLを自動検知します',
      'set.clipAutoTitle': '検知URLをそのまま自動追加',
      'set.clipAutoDesc': '監視ON時、入力欄に貼るだけでなく即キュー投入',
      'set.trayTitle': 'メニューバー / トレイに常駐',
      'set.trayDesc': 'ウィンドウを閉じてもアイコンから即呼び出せます',
      'set.notifyTitle': 'キュー完了時にデスクトップ通知',
      'set.notifyDesc': 'すべてのダウンロード終了時にミニマル通知を表示',
      'set.soundTitle': 'キュー完了時にサウンド再生',
      'set.soundDesc': '完了を控えめなネオンチャイムでお知らせ',
      'set.soundTest': '試聴',
      'set.soundTestTitle': '完了サウンドを試聴',

      'set.mp3Bitrate': 'MP3 既定ビットレート',
      'opt.bitrate320': '320 kbps（最高音質）',
      'set.subfolderTitle': '自動サブフォルダ整理',
      'set.subfolderDesc': 'プレイリスト・チャンネル名でフォルダ分け',
      'set.skipDupTitle': '重複スキップ（差分ダウンロード）',
      'set.skipDupDesc': '取得済みIDを記録し、新着動画だけを落とします',
      'set.clearArchive': '重複スキップ履歴をリセット',
      'set.metaTitle': 'メタデータ埋め込み',
      'set.metaDesc': 'タイトル・チャンネル名・公開日などを記録',
      'set.thumbTitle': 'サムネイル埋め込み',
      'set.thumbDesc': 'MP3/MP4等にアートワークを自動適用（WAV除く）',
      'set.chapTitle': 'チャプター埋め込み',
      'set.chapDesc': '動画内のチャプター区切りを保持',
      'set.subTitle': '字幕埋め込み（日本語 / 英語）',
      'set.subDesc': '動画ファイル内に字幕トラックを同梱',

      'engine.ytdlpLabel': 'yt-dlp コア',
      'engine.denoLabel': 'Deno (JSランタイム)',
      'engine.ffmpegLabel': 'FFmpeg (結合・変換)',
      'engine.checking': '確認中...',
      'engine.installed': '導入済み',
      'engine.notInstalled': '未導入',
      'engine.bundledOk': '同梱済み (OK)',
      'engine.notFound': '未検出',
      'engine.channelLabel': 'yt-dlp 更新チャンネル',
      'opt.chNightly': 'Nightly（推奨・仕様変更に最速対応）',
      'opt.chStable': 'Stable（安定版）',
      'engine.updateBtn': 'エンジンを最新に更新',
      'engine.diagnoseBtn': '動作診断テスト',
      'engine.openLogBtn': '失敗ログを開く',
      'toast.allFailed': 'ダウンロード失敗（{fail}件）：{err}',
      'toast.allSkipped': '重複スキップ履歴により {skip}件スキップされました（履歴リセットで再DL可）',
      'toast.diagOk': 'エンジン診断OK（yt-dlp: {yt} / FFmpeg: OK / 書込OK）',
      'toast.diagFail': 'エンジン異常または保存先書込不可を検出。「エンジンを最新に更新」で修復してください',
      'toast.logNotFound': '失敗ログはまだありません（設定フォルダを開きました）',
      'set.speedLimit': 'ダウンロード速度上限',
      'opt.speedUnlimited': '無制限（フルスピード）',
      'set.sleepTitle': 'ダウンロード中のスリープ防止',
      'set.sleepDesc': '実行中のみPCのスリープを抑制します',
      'set.cookiesLabel': 'ブラウザ Cookie 連携（任意）',
      'opt.cookiesNone': '使用しない（標準）',
      'set.cookiesHint': '年齢制限やログイン必須の動画が必要な場合のみ選択してください。',

      // Playlist Modal
      'modal.playlistTitle': 'プレイリストURLを検出',
      'modal.playlistDesc': 'このリンクにはプレイリスト情報が含まれています。どちらの方法でキューに追加しますか？',
      'modal.cancel': 'キャンセル',
      'modal.single': 'この動画のみ',
      'modal.playlist': 'プレイリスト全体',

      // Cyber Alert & Drop Overlay
      'alert.invalidUrl': '有効なURLリンクではありません（http:// または https:// で始まるリンクをコピーしてください）',
      'alert.emptyClipboard': 'クリップボードが空です。動画のリンクをコピーしてから押してください',
      'alert.dropNoUrl': 'ドロップされた内容からURLを検出できませんでした',
      'drop.title': 'リンクまたはURLリストをここにドロップ',
      'drop.sub': 'ブラウザのURL・動画リンク・.txt / .webloc ファイルをそのままキューへ追加します',

      // Toasts
      'toast.dirChanged': '保存先フォルダを変更しました',
      'toast.clipMonChanged': 'クリップボード監視を {state} にしました',
      'toast.addFailed': '追加に失敗しました',
      'toast.addedCount': '{count}件をキューに追加しました',
      'toast.archiveCleared': '重複スキップ履歴をリセットしました',
      'toast.engineUpdated': 'エンジンを最新バージョンに更新しました',
      'toast.engineUpdateFailed': '更新に失敗しました',
      'toast.clipAutoAdded': 'クリップボードのURLを自動追加しました',
      'toast.clipDetected': 'クリップボードからURLを検知しました',
      'toast.allDone': 'すべてのダウンロードが完了しました（{ok}件）',
      'toast.allDonePartial': 'キュー完了（成功 {ok}件 / 失敗 {fail}件）',
      // App Updater (ConoHa / GitHub Hybrid)
      'update.btn': '更新',
      'update.btnTitle': 'ConoHa / GitHubサーバーからアプリ更新を確認',
      'update.checking': '更新サーバーへ最新バージョンを確認中...',
      'update.available': '新バージョン v{ver} が利用可能です（現在 v{cur}）',
      'update.upToDate': '最新バージョンです（v{cur} · {src}確認済み）',
      'update.downloading': 'v{ver} をダウンロード中... {progress}',
      'update.downloaded': 'v{ver} のダウンロード完了！開いてインストールできます',
      'update.downloadNow': '今すぐ更新',
      'update.openInstaller': '開いてインストール',
      'update.reopenInstaller': 'もう一度開く',
      'update.openFolder': 'フォルダを開く',
      'update.quitToInstall': '終了して更新',
      'update.quitToInstallFull': 'アプリを終了して更新',
      'update.statusInstalling': '起動・展開中 ({pct}%)',
      'update.statusLaunched': '起動済み',
      'update.installingVerifying': 'インストーラーを確認しています...',
      'update.installingLaunching': 'インストーラーを起動しています... ({sec}秒経過)',
      'update.installingUnpacking': 'インストーラーを展開・セキュリティ確認中... ({sec}秒経過)',
      'update.installLaunched': 'v{ver} のインストーラーを起動しました！画面の案内に従って更新してください',
      'install.titleLaunching': 'インストーラーを起動・展開しています...',
      'install.titleReady': 'インストーラーを起動しました',
      'install.descLaunching': 'Windows のセキュリティ確認とインストーラーの展開を行っています。セットアップ画面が表示されるまでそのままお待ちください。',
      'install.descReady': 'セットアップ画面の案内に従って更新を完了してください。上書き時に自動でアプリを閉じるか、下のボタンから終了できます。',
      'install.stageVerifying': 'ダウンロード済みファイルを検証中...',
      'install.stageLaunching': 'インストーラーを起動中（セキュリティ確認待機）...',
      'install.stageUnpacking': 'セットアップデータを展開中（しばらくお待ちください）...',
      'install.stageReady': '起動完了！セットアップ画面を確認してください',
      'install.step1': 'ダウンロード済みインストーラーを検証',
      'install.step2': 'OS へ起動要求・セキュリティ確認と展開を待機',
      'install.step3': 'セットアップ画面の起動完了（案内に従って更新）',
      'install.hintWait': 'インストーラーは約190MBあるため、起動・展開に数秒〜十数秒かかる場合があります。フリーズではありませんのでそのままお待ちください。',
      'install.hintReady': '画面が見当たらない場合は、タスクバーに隠れているアイコンを確認するか「フォルダを開く」から直接インストーラーを実行してください。',
      'install.elapsed': '経過: {sec}秒',
      'update.errFileNotFound': 'ダウンロード済みの更新ファイルが見つかりません。もう一度ダウンロードしてください',
      'update.cancel': 'キャンセル',
      'update.openServerSettings': 'サーバー設定',
      'update.currentVerLabel': '現在のバージョン',
      'update.statusLabel': 'アップデート状態',
      'update.lastCheckedLabel': '最終確認',
      'update.sourceLabel': '更新サーバーの取得先',
      'opt.srcConohaFirst': 'ConoHa優先（未配置時はGitHub自動参照）',
      'opt.srcConohaOnly': 'ConoHaサーバーのみ',
      'opt.srcGithubOnly': 'GitHub Releasesのみ',
      'update.statusIdle': '未確認',
      'update.statusChecking': '確認中...',
      'update.statusAvailable': 'v{ver} あり ({src})',
      'update.statusUpToDate': '最新 ({src})',
      'update.statusDownloading': 'DL中 ({pct}%)',
      'update.statusDownloaded': 'インストール待機',
      'update.statusError': '確認エラー',
      'update.serverUrlLabel': 'ConoHa 更新マニフェスト URL (latest.json)',
      'update.saveAndCheck': '保存＆確認',
      'update.serverUrlHint': 'ConoHaに置いたフォルダURLまたは latest.json のURLを入力します。',
      'update.autoCheckTitle': '起動時＆定期的に更新を自動確認',
      'update.autoCheckDesc': '起動時と1時間ごとにサーバーの更新を自動でチェックします',
      'update.autoPromptTitle': '更新検出時に確認ダイアログを自動表示',
      'update.autoPromptDesc': 'サーバーに新バージョンがあると確認画面を自動で開きます',
      'update.checkBtn': '今すぐ更新を確認',
      'update.modalTitle': '新しいバージョンが利用可能です',
      'update.modalDesc': 'サーバーに新しい RiftDrop が公開されています。今すぐダウンロードして更新しますか？',
      'update.modalSkip': 'この版をスキップ',
      'update.modalLater': 'あとで',
      'update.errNoUrl': 'ConoHaサーバーのURLが未設定です。設定から latest.json のURLを入力してください',
      'update.errInvalidJson': 'latest.json の形式が正しくありません（JSONを確認してください）',
      'update.errNoFile': 'お使いのOS向けダウンロードURLが見つかりません',
      'update.errTimeout': '更新サーバーへの接続がタイムアウトしました',
      'update.errChecksum': 'ダウンロードファイルの整合性チェック（SHA-256）に失敗しました',
      'update.errGeneric': '更新確認に失敗しました（{detail}）',
      'toast.updateUrlSaved': 'ConoHa更新サーバーURLを保存しました',
      'toast.updateSkipped': 'v{ver} の自動通知をスキップしました（更新ボタンからいつでも更新できます）',
      'toast.selectToDelete': '削除したい項目をクリックして選択してください',
      'toast.deletedSelected': '{count}件を削除しました',
      'toast.deletedAll': 'キューを全て削除しました',
      'toast.langSwitched': '表示言語を日本語に切り替えました',
    },

    en: {
      // Titlebar
      'engine.statusTitle': 'Engine Status',
      'engine.ready': 'Ready (yt-dlp {ver})',
      'engine.notReady': 'Engine Not Ready',
      'resolving.default': 'Resolving...',
      'theme.switcherTitle': 'Neon Accent Color (10 Themes)',
      'lang.switcherTitle': 'Switch Language (Japanese / English)',
      'font.switcherTitle': 'Font Size',
      'font.sm': 'S',
      'font.md': 'M',
      'font.lg': 'L',
      'font.xl': 'XL',
      'clipboard.titleOn': 'Clipboard Monitor (ON)',
      'clipboard.titleOff': 'Clipboard Monitor (OFF)',
      'folder.openTitle': 'Open Download Folder',
      'settings.openTitle': 'Settings',
      'win.min': 'Minimize',
      'win.max': 'Maximize',
      'win.close': 'Close',

      // Engine Banner
      'engine.preparing': 'Preparing engine...',

      // Input Deck
      'input.placeholder': 'Paste a URL, or press "Add to Queue" empty to auto-paste from clipboard',
      'input.pasteBtn': 'Download',
      'input.pasteTitle': 'Paste clipboard link and start downloading',
      'input.addBtn': 'Add Queue',
      'saveDir.label': 'Save To',
      'saveDir.loading': 'Loading...',
      'saveDir.openTitle': 'Click to open download folder',
      'saveDir.changeBtn': 'Change',
      'saveDir.changeTitle': 'Change download folder',
      'quick.output': 'Format',
      'quick.fmtOriginal': 'Original',
      'badge.original': 'ORIGINAL',
      'quick.mp4Compat': 'MP4 Compat',
      'quick.quality': 'Quality',
      'quick.resOriginal': 'Original',
      'quick.audioQuality': 'Bitrate',
      'quick.concurrent': 'Parallel',
      'quick.concurrentTitle': 'Change concurrent downloads',

      // Queue Toolbar
      'filter.all': 'All',
      'filter.active': 'Active',
      'filter.done': 'Done',
      'filter.error': 'Failed',
      'queue.pauseAllTitle': 'Pause / Resume all downloads',
      'queue.pause': 'Pause',
      'queue.resumeAll': 'Resume All',
      'queue.retryFailed': 'Retry Failed',
      'queue.deleteSelected': 'Delete',
      'queue.deleteSelectedCount': 'Delete ({count})',
      'queue.deleteSelectedTitle': 'Delete selected item(s) (click rows to select)',
      'queue.deleteAll': 'Delete All',

      // Empty State
      'empty.title': 'Queue is Empty',
      'empty.sub': 'Copy a link and hit "Add Queue", or drag & drop URLs / text files anywhere here.',

      // Queue Row Actions & Status
      'row.openFile': 'Reveal in Folder',
      'row.pause': 'Pause',
      'row.resume': 'Resume / Retry',
      'row.moveTop': 'Move to Top',
      'row.remove': 'Remove',
      'status.queued': 'Queued',
      'status.connecting': 'Connecting...',
      'status.downloading': 'Downloading',
      'status.merging': 'Merging / Converting...',
      'status.postprocess': 'Post-processing...',
      'status.paused': 'Paused',
      'status.skipped': 'Skipped (Duplicate)',
      'status.done': 'Completed',
      'status.error': 'Failed',
      'status.spawnError': 'Launch Error',

      // Settings Drawer
      'settings.title': 'Settings',
      'settings.close': 'Close',
      'tab.general': 'General',
      'tab.quality': 'Quality',
      'tab.engine': 'Update / Engine',

      'set.language': 'Language / 表示言語',
      'set.downloadDir': 'Download Folder (Changeable Anytime)',
      'set.browse': 'Browse',
      'set.maxConcurrent': 'Max Concurrent Downloads',
      'set.concurrentMid': '5 (Default)',
      'set.themeColor': 'Neon Key Color (10 Variations)',
      'set.playlistBehavior': 'Playlist URL Behavior',
      'opt.playlistAsk': 'Ask every time (Single or Playlist)',
      'opt.playlistSingle': 'Always download single video',
      'opt.playlistAll': 'Always download entire playlist',
      'set.autoStartTitle': 'Auto-start downloads when added',
      'set.autoStartDesc': 'If OFF, items wait until manually resumed',
      'set.clipMonTitle': 'Clipboard URL Monitor',
      'set.clipMonDesc': 'Automatically detect copied video URLs',
      'set.clipAutoTitle': 'Auto-queue detected URLs',
      'set.clipAutoDesc': 'Immediately add detected links to the queue',
      'set.trayTitle': 'Keep in Menu Bar / System Tray',
      'set.trayDesc': 'Stay accessible from the icon even when closed',
      'set.notifyTitle': 'Desktop Notification on Completion',
      'set.notifyDesc': 'Show a minimal alert when the queue finishes',
      'set.soundTitle': 'Play Chime on Completion',
      'set.soundDesc': 'Play a subtle neon glass chime when all done',
      'set.soundTest': 'Preview',
      'set.soundTestTitle': 'Preview completion chime',

      'set.mp3Bitrate': 'Default MP3 Bitrate',
      'opt.bitrate320': '320 kbps (Highest)',
      'set.subfolderTitle': 'Auto Subfolder Organization',
      'set.subfolderDesc': 'Group files by playlist or channel name',
      'set.skipDupTitle': 'Skip Duplicates (Incremental Sync)',
      'set.skipDupDesc': 'Track downloaded IDs and fetch only new videos',
      'set.clearArchive': 'Reset Duplicate Skip History',
      'set.metaTitle': 'Embed Metadata',
      'set.metaDesc': 'Save title, uploader, and upload date tags',
      'set.thumbTitle': 'Embed Thumbnail',
      'set.thumbDesc': 'Attach cover art to MP3/MP4 (except WAV)',
      'set.chapTitle': 'Embed Chapters',
      'set.chapDesc': 'Preserve video chapter markers',
      'set.subTitle': 'Embed Subtitles (JA / EN)',
      'set.subDesc': 'Mux subtitle tracks inside video files',

      'engine.ytdlpLabel': 'yt-dlp Core',
      'engine.denoLabel': 'Deno (JS Runtime)',
      'engine.ffmpegLabel': 'FFmpeg (Mux / Convert)',
      'engine.checking': 'Checking...',
      'engine.installed': 'Installed',
      'engine.notInstalled': 'Not Installed',
      'engine.bundledOk': 'Bundled (OK)',
      'engine.notFound': 'Missing',
      'engine.channelLabel': 'yt-dlp Update Channel',
      'opt.chNightly': 'Nightly (Recommended · Fastest fixes)',
      'opt.chStable': 'Stable',
      'engine.updateBtn': 'Update Engine Now',
      'engine.diagnoseBtn': 'Run Self-Test',
      'engine.openLogBtn': 'Open Debug Log',
      'toast.allFailed': 'Download failed ({fail} item(s)): {err}',
      'toast.allSkipped': 'Skipped {skip} item(s) via duplicate archive (reset history to re-download)',
      'toast.diagOk': 'Engine OK (yt-dlp: {yt} / FFmpeg: OK / Writable)',
      'toast.diagFail': 'Engine check failed. Click "Update Engine Now" to repair.',
      'toast.logNotFound': 'No failure log yet (opened app data folder)',
      'set.speedLimit': 'Download Speed Limit',
      'opt.speedUnlimited': 'Unlimited (Full Speed)',
      'set.sleepTitle': 'Prevent Sleep While Downloading',
      'set.sleepDesc': 'Keep system awake only during active transfers',
      'set.cookiesLabel': 'Browser Cookies (Optional)',
      'opt.cookiesNone': 'Disabled (Default)',
      'set.cookiesHint': 'Enable only for age-restricted or login-required videos.',

      // Playlist Modal
      'modal.playlistTitle': 'Playlist URL Detected',
      'modal.playlistDesc': 'This link contains playlist data. How would you like to add it to the queue?',
      'modal.cancel': 'Cancel',
      'modal.single': 'This Video Only',
      'modal.playlist': 'Entire Playlist',

      // Cyber Alert & Drop Overlay
      'alert.invalidUrl': 'Not a valid URL link (please copy a link starting with http:// or https://)',
      'alert.emptyClipboard': 'Clipboard is empty. Copy a video link first and try again.',
      'alert.dropNoUrl': 'No valid URL detected in the dropped item.',
      'drop.title': 'Drop Link or URL List Here',
      'drop.sub': 'Drop browser URLs, video links, or .txt / .webloc files to queue instantly.',

      // Toasts
      'toast.dirChanged': 'Download folder updated',
      'toast.clipMonChanged': 'Clipboard monitor turned {state}',
      'toast.addFailed': 'Failed to add item',
      'toast.addedCount': 'Added {count} item(s) to queue',
      'toast.archiveCleared': 'Duplicate skip history reset',
      'toast.engineUpdated': 'Engine updated to latest version',
      'toast.engineUpdateFailed': 'Engine update failed',
      'toast.clipAutoAdded': 'Clipboard URL auto-added to queue',
      'toast.clipDetected': 'Video URL detected from clipboard',
      'toast.allDone': 'All downloads completed ({ok} item(s))',
      'toast.allDonePartial': 'Queue finished ({ok} done / {fail} failed)',
      // App Updater (ConoHa / GitHub Hybrid)
      'update.btn': 'Update',
      'update.btnTitle': 'Check for app updates from ConoHa / GitHub',
      'update.checking': 'Checking update server for latest release...',
      'update.available': 'New version v{ver} is available (current v{cur})',
      'update.upToDate': 'Up to date (v{cur} · verified via {src})',
      'update.downloading': 'Downloading v{ver}... {progress}',
      'update.downloaded': 'v{ver} downloaded! Ready to open installer',
      'update.downloadNow': 'Update Now',
      'update.openInstaller': 'Open Installer',
      'update.reopenInstaller': 'Open Again',
      'update.openFolder': 'Open Folder',
      'update.quitToInstall': 'Quit & Update',
      'update.quitToInstallFull': 'Quit App to Update',
      'update.statusInstalling': 'Launching ({pct}%)',
      'update.statusLaunched': 'Launched',
      'update.installingVerifying': 'Verifying installer package...',
      'update.installingLaunching': 'Launching installer... ({sec}s elapsed)',
      'update.installingUnpacking': 'Unpacking & security scan in progress... ({sec}s elapsed)',
      'update.installLaunched': 'Installer for v{ver} launched! Follow the setup wizard to update.',
      'install.titleLaunching': 'Launching & Unpacking Installer...',
      'install.titleReady': 'Installer Launched',
      'install.descLaunching': 'Windows is scanning and unpacking the installer payload. Please wait until the setup window appears.',
      'install.descReady': 'Follow the setup wizard to complete the update. RiftDrop will exit cleanly when updating, or click Quit below.',
      'install.stageVerifying': 'Verifying downloaded package...',
      'install.stageLaunching': 'Requesting OS launch (security check)...',
      'install.stageUnpacking': 'Unpacking setup payload (please wait)...',
      'install.stageReady': 'Ready! Check the setup window',
      'install.step1': 'Verify downloaded installer package',
      'install.step2': 'Launch via OS & wait for security scan / unpack',
      'install.step3': 'Setup wizard launched (follow prompts to update)',
      'install.hintWait': 'The installer is ~190 MB, so Windows Defender scanning and unpacking may take several seconds. The app is not frozen.',
      'install.hintReady': 'If you do not see the setup window, check your taskbar or click "Open Folder" to run the installer manually.',
      'install.elapsed': 'Elapsed: {sec}s',
      'update.errFileNotFound': 'Downloaded update file not found. Please download the update again.',
      'update.cancel': 'Cancel',
      'update.openServerSettings': 'Server Settings',
      'update.currentVerLabel': 'Current Version',
      'update.statusLabel': 'Update Status',
      'update.lastCheckedLabel': 'Last Checked',
      'update.sourceLabel': 'Update Server Source',
      'opt.srcConohaFirst': 'ConoHa First (Fallback to GitHub)',
      'opt.srcConohaOnly': 'ConoHa Server Only',
      'opt.srcGithubOnly': 'GitHub Releases Only',
      'update.statusIdle': 'Not Checked',
      'update.statusChecking': 'Checking...',
      'update.statusAvailable': 'v{ver} Ready ({src})',
      'update.statusUpToDate': 'Up to Date ({src})',
      'update.statusDownloading': 'Downloading ({pct}%)',
      'update.statusDownloaded': 'Ready to Install',
      'update.statusError': 'Check Error',
      'update.serverUrlLabel': 'ConoHa Update Manifest URL (latest.json)',
      'update.saveAndCheck': 'Save & Check',
      'update.serverUrlHint': 'Enter your ConoHa folder URL or direct latest.json URL.',
      'update.autoCheckTitle': 'Auto-check on startup & periodically',
      'update.autoCheckDesc': 'Automatically checks the server at launch and every hour',
      'update.autoPromptTitle': 'Auto-open confirmation popup on update',
      'update.autoPromptDesc': 'Prompts you automatically when a newer version is live',
      'update.checkBtn': 'Check for Updates Now',
      'update.modalTitle': 'New Version Available',
      'update.modalDesc': 'A newer build of RiftDrop is live on the server. Download and update now?',
      'update.modalSkip': 'Skip Version',
      'update.modalLater': 'Later',
      'update.errNoUrl': 'ConoHa update URL is empty. Set your latest.json URL in Settings.',
      'update.errInvalidJson': 'Invalid latest.json format on server.',
      'update.errNoFile': 'No matching installer URL found for your OS.',
      'update.errTimeout': 'Connection to update server timed out.',
      'update.errChecksum': 'Downloaded file failed SHA-256 integrity verification.',
      'update.errGeneric': 'Update check failed ({detail})',
      'toast.updateUrlSaved': 'Saved ConoHa update server URL',
      'toast.updateSkipped': 'Skipped auto-prompt for v{ver} (still available via Update button)',
      'toast.selectToDelete': 'Click item(s) in the queue to select them for deletion',
      'toast.deletedSelected': 'Deleted {count} item(s)',
      'toast.deletedAll': 'Deleted all items from queue',
      'toast.langSwitched': 'Switched language to English',
    },
  };

  let currentLang = 'ja';

  function setLang(lang) {
    currentLang = lang === 'en' ? 'en' : 'ja';
    document.documentElement.lang = currentLang;
    document.documentElement.setAttribute('data-lang', currentLang);
    return currentLang;
  }

  function getLang() {
    return currentLang;
  }

  function t(key, vars) {
    const table = DICT[currentLang] || DICT.ja;
    let str = (key in table) ? table[key] : (DICT.ja[key] || key);
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
      }
    }
    return str;
  }

  function translateDynamicStatus(rawText, status) {
    if (currentLang === 'ja') {
      return rawText || DICT.ja['status.queued'];
    }
    const text = String(rawText || '').trim();
    if (!text) return t('status.queued');

    const directMap = {
      '待機中': 'status.queued',
      '接続中...': 'status.connecting',
      'ダウンロード中': 'status.downloading',
      '結合・変換中...': 'status.merging',
      '後処理・結合中...': 'status.postprocess',
      '一時停止中': 'status.paused',
      '重複スキップ済み': 'status.skipped',
      '完了': 'status.done',
      '失敗': 'status.error',
      '保存失敗': 'status.error',
      'ファイル未検出のため再取得中...': 'status.connecting',
      '互換モードで再試行中...': 'status.connecting',
      '互換モードで再試行待機...': 'status.connecting',
      '起動エラー': 'status.spawnError',
    };
    if (directMap[text]) return t(directMap[text]);

    const retryMatch = text.match(/リトライ待機\s*\((\d+\/\d+)\)/);
    if (retryMatch) return `Retrying (${retryMatch[1]})...`;

    if (status && directMap[status]) return t(directMap[status]);
    return text;
  }

  function translateEngineText(rawText) {
    if (currentLang === 'ja') return rawText || t('engine.preparing');
    const text = String(rawText || '');
    if (!text) return t('engine.preparing');
    if (text.includes('エンジン準備完了')) return 'Engine ready';
    if (text.includes('Deno を展開中')) return 'Extracting Deno runtime...';
    if (text.includes('Deno ランタイムをダウンロード中')) {
      const m = text.match(/(\d+%)/);
      return `Downloading Deno runtime... ${m ? m[1] : ''}`.trim();
    }
    if (text.includes('Deno JSランタイムを取得中')) return 'Fetching Deno JS runtime...';
    if (text.includes('yt-dlp') && text.includes('ダウンロード中')) {
      const m = text.match(/yt-dlp \(([^)]+)\).*?(\d+%)/);
      if (m) return `Downloading yt-dlp (${m[1]})... ${m[2]}`;
      return 'Downloading yt-dlp...';
    }
    if (text.includes('yt-dlp') && text.includes('取得中')) {
      const m = text.match(/yt-dlp \(([^)]+)\)/);
      return `Fetching yt-dlp${m ? ` (${m[1]})` : ''}...`;
    }
    if (text.startsWith('エラー:')) return text.replace('エラー:', 'Error:');
    return text;
  }

  function translateResolvingText(rawText) {
    if (currentLang === 'ja') return rawText || t('resolving.default');
    const text = String(rawText || '');
    if (text.includes('リスト / チャンネルを解析中')) return 'Resolving playlist / channel...';
    return text || t('resolving.default');
  }

  function applyDomTranslations() {
    document.querySelectorAll('[data-i18n]').forEach((node) => {
      const key = node.getAttribute('data-i18n');
      if (key) node.textContent = t(key);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((node) => {
      const key = node.getAttribute('data-i18n-placeholder');
      if (key) node.setAttribute('placeholder', t(key));
    });
    document.querySelectorAll('[data-i18n-title]').forEach((node) => {
      const key = node.getAttribute('data-i18n-title');
      if (key) node.setAttribute('title', t(key));
    });
    document.querySelectorAll('[data-i18n-aria]').forEach((node) => {
      const key = node.getAttribute('data-i18n-aria');
      if (key) node.setAttribute('aria-label', t(key));
    });
  }

  window.RiftI18n = {
    DICT,
    setLang,
    getLang,
    t,
    translateDynamicStatus,
    translateEngineText,
    translateResolvingText,
    applyDomTranslations,
  };
})();
