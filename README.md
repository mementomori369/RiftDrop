# RiftDrop v1.3.2

macOS / Windows 両対応のダーク＆ネオンカラー高速メディアダウンローダー。

## 主な機能
- **無制限キュー＆仮想スクロール**：大量のキューを積んでも軽量・60fps動作
- **オリジナル品質ベース＋即座の形式切替**：Original（無劣化最高品質）/ MP4（互換・編集用）/ MP3 (320k〜128k) / WAV / FLAC / M4A
- **同時ダウンロード数調整**：デフォルト5（1〜10までリアルタイム変更可能）
- **チャンネル＆プレイリスト対応**：プレイリスト付き動画URLでは「単一 / 全体」を確認ダイアログで選択可能
- **5種の蛍光キーカラー切替**：Cyber Cyan / Acid Lime / Laser Magenta / Hyper Violet / Solar Amber
- **エンジン自動セットアップ＆ワンクリック更新**：`yt-dlp`（Nightly/Stable）＋ YouTube EJS用 `Deno` ランタイムを自動取得・更新、`FFmpeg` 同梱
- **実用ユーティリティ**：自動サブフォルダ整理、重複スキップ（差分DL）、レジューム永続化、自動リトライ、クリップボード監視、帯域制限、スリープ防止、Cookie連携

## ローカル実行・ビルド手順（macOS）
```bash
npm install
npm start          # 開発起動
npm run build:mac  # dist/ に .dmg を生成
```

## macOS / Windows 同時自動ビルド（GitHub Actions）
GitHubリポジトリにプッシュすると `.github/workflows/build.yml` が自動起動し、
`Actions` タブの Artifacts から macOS用 `.dmg` と Windows用 `.exe` をダウンロードできます。
`v1.3.2` などのタグをプッシュすると GitHub Releases にも自動公開されます。
