const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const IS_MAC = process.platform === 'darwin';
const IS_WIN = process.platform === 'win32';

function findElectronCacheZip(electronVersion) {
  const cacheBase = path.join(os.homedir(), 'Library', 'Caches', 'electron');
  if (!fs.existsSync(cacheBase)) return null;

  const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
  const targetName = `electron-v${electronVersion}-darwin-${arch}.zip`;
  const results = [];

  function walk(dir, depth) {
    if (depth > 4) return;
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const ent of entries) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(full, depth + 1);
      } else if (ent.name === targetName) {
        results.push(full);
      }
    }
  }
  walk(cacheBase, 0);
  return results[0] || null;
}

function ensureMacElectron() {
  const electronDir = path.join(ROOT, 'node_modules', 'electron');
  const distDir = path.join(electronDir, 'dist');
  const pathTxt = path.join(electronDir, 'path.txt');
  const binPath = path.join(distDir, 'Electron.app', 'Contents', 'MacOS', 'Electron');

  if (fs.existsSync(pathTxt) && fs.existsSync(binPath)) {
    return binPath;
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(electronDir, 'package.json'), 'utf-8'));
  const ver = pkg.version;
  console.log(`[RiftDrop] Electron v${ver} バイナリを確認・セットアップしています...`);

  let zipPath = findElectronCacheZip(ver);
  if (!zipPath) {
    console.log('[RiftDrop] キャッシュを取得しています...');
    const env = { ...process.env };
    delete env.ELECTRON_SKIP_BINARY_DOWNLOAD;
    try {
      execFileSync(process.execPath, [path.join(electronDir, 'install.js')], {
        cwd: electronDir,
        env,
        stdio: 'inherit',
      });
    } catch (_) {}
    if (fs.existsSync(pathTxt) && fs.existsSync(binPath)) {
      return binPath;
    }
    zipPath = findElectronCacheZip(ver);
  }

  if (!zipPath) {
    console.error('[RiftDrop] Electron のキャッシュZIPが見つかりませんでした。');
    process.exit(1);
  }

  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(distDir, { recursive: true });
  execFileSync('/usr/bin/ditto', ['-x', '-k', zipPath, distDir], { stdio: 'inherit' });
  fs.writeFileSync(pathTxt, 'Electron.app/Contents/MacOS/Electron', 'utf-8');
  fs.writeFileSync(path.join(distDir, 'version'), `v${ver}`, 'utf-8');
  try {
    execFileSync('/usr/bin/xattr', ['-cr', distDir], { stdio: 'ignore' });
  } catch (_) {}

  if (!fs.existsSync(binPath)) {
    console.error('[RiftDrop] Electron バイナリの展開に失敗しました:', binPath);
    process.exit(1);
  }
  return binPath;
}

function ensureFfmpeg() {
  const ffmpegDir = path.join(ROOT, 'node_modules', 'ffmpeg-static');
  if (!fs.existsSync(ffmpegDir)) return;
  try {
    const fp = require('ffmpeg-static');
    if (fp && fs.existsSync(fp)) return;
  } catch (_) {}
  console.log('[RiftDrop] ffmpeg-static をセットアップしています...');
  try {
    execFileSync(process.execPath, [path.join(ffmpegDir, 'install.js')], {
      cwd: ffmpegDir,
      stdio: 'inherit',
    });
  } catch (err) {
    console.warn('[RiftDrop] ffmpeg-static セットアップ警告:', err.message);
  }
}

function main() {
  ensureFfmpeg();

  let electronBin;
  if (IS_MAC) {
    electronBin = ensureMacElectron();
  } else {
    electronBin = require('electron');
  }

  console.log('[RiftDrop] アプリを起動します...');
  const child = spawn(electronBin, [ROOT], {
    cwd: ROOT,
    stdio: 'inherit',
    windowsHide: false,
  });

  child.on('exit', (code, signal) => {
    if (signal) process.kill(process.pid, signal);
    process.exit(code ?? 0);
  });
}

main();
