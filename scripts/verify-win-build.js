const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const ver = pkg.version;
const product = (pkg.build && pkg.build.productName) || 'RiftDrop';
const distDir = path.join(ROOT, 'dist');
const unpackedDir = path.join(distDir, 'win-unpacked');

const icuPath = path.join(unpackedDir, 'icudtl.dat');
if (!fs.existsSync(icuPath)) {
  console.error('❌ icudtl.dat が dist/win-unpacked に見つかりません！');
  process.exit(1);
}
const icuSize = fs.statSync(icuPath).size;
if (icuSize < 1000000) {
  console.error(`❌ icudtl.dat のサイズが異常です (${icuSize} bytes)`);
  process.exit(1);
}
console.log(`✅ icudtl.dat 確認OK (${(icuSize / 1024 / 1024).toFixed(2)} MB)`);

const asarPath = path.join(unpackedDir, 'resources', 'app.asar');
if (!fs.existsSync(asarPath)) {
  console.error('❌ resources/app.asar が見つかりません！');
  process.exit(1);
}
console.log(`✅ app.asar 確認OK (${(fs.statSync(asarPath).size / 1024 / 1024).toFixed(2)} MB)`);

const ffmpegPath = path.join(unpackedDir, 'resources', 'app.asar.unpacked', 'node_modules', 'ffmpeg-static', 'ffmpeg.exe');
if (!fs.existsSync(ffmpegPath)) {
  console.error('❌ ffmpeg.exe が app.asar.unpacked に見つかりません！');
  process.exit(1);
}
console.log(`✅ ffmpeg.exe 確認OK (${(fs.statSync(ffmpegPath).size / 1024 / 1024).toFixed(2)} MB)`);

const ffprobePath = path.join(unpackedDir, 'resources', 'app.asar.unpacked', 'node_modules', 'ffprobe-static', 'bin', 'win32', 'x64', 'ffprobe.exe');
if (!fs.existsSync(ffprobePath)) {
  console.error('❌ ffprobe.exe が app.asar.unpacked に見つかりません！');
  process.exit(1);
}
console.log(`✅ ffprobe.exe 確認OK (${(fs.statSync(ffprobePath).size / 1024 / 1024).toFixed(2)} MB)`);

const setupExe = path.join(distDir, `${product}-v${ver}-win-x64-Setup.exe`);
const zipFile = path.join(distDir, `${product}-v${ver}-win-x64.zip`);

let ok = true;
if (!fs.existsSync(setupExe)) {
  console.error(`❌ NSIS インストーラーが見つかりません: ${setupExe}`);
  ok = false;
} else {
  console.log(`✅ NSIS インストーラー確認OK: ${path.basename(setupExe)} (${(fs.statSync(setupExe).size / 1024 / 1024).toFixed(1)} MB)`);
}

if (!fs.existsSync(zipFile)) {
  console.error(`❌ ZIP アーカイブが見つかりません: ${zipFile}`);
  ok = false;
} else {
  console.log(`✅ ZIP アーカイブ確認OK: ${path.basename(zipFile)} (${(fs.statSync(zipFile).size / 1024 / 1024).toFixed(1)} MB)`);
}

if (!ok) process.exit(1);
console.log('🎉 RiftDrop Windows ビルド検品（ICU / FFmpeg / NSIS .exe / ZIP）すべて合格しました！');
