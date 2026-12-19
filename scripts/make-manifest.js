const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8'));
const version = pkg.version;

const baseUrl = (process.argv[2] || '').trim().replace(/\/+$/, '');
const notesJa = process.argv[3] || `RiftDrop v${version} アップデート`;
const notesEn = process.argv[4] || `RiftDrop v${version} update`;

const fileNames = {
  'mac-arm64': `RiftDrop-v${version}-mac-arm64.dmg`,
  'mac-x64': `RiftDrop-v${version}-mac-x64.dmg`,
  'win-x64': `RiftDrop-v${version}-win-x64-Setup.exe`,
  'win-x64-exe': `RiftDrop-v${version}-win-x64-Setup.exe`,
  'win-x64-zip': `RiftDrop-v${version}-win-x64.zip`,
};

const downloads = {};
const sha256 = {};
const distDir = path.join(ROOT, 'dist');

for (const [key, fname] of Object.entries(fileNames)) {
  downloads[key] = baseUrl ? `${baseUrl}/${fname}` : fname;
  const distFile = path.join(distDir, fname);
  if (fs.existsSync(distFile)) {
    const hash = crypto.createHash('sha256').update(fs.readFileSync(distFile)).digest('hex');
    sha256[key] = hash;
  }
}

const manifest = {
  version,
  releaseDate: new Date().toISOString().slice(0, 10),
  notes: notesJa,
  notesEn,
  downloads,
  ...(Object.keys(sha256).length > 0 ? { sha256 } : {}),
};

const outDir = path.join(ROOT, 'conoha-upload');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'latest.json');
fs.writeFileSync(outFile, JSON.stringify(manifest, null, 2) + '\n', 'utf-8');
console.log(`[RiftDrop] ConoHaアップロード用マニフェストを生成しました: ${outFile}`);
