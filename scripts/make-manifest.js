const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8'));
const version = pkg.version;

const baseUrl = (process.argv[2] || 'https://arayashiki.link/riftdrop').replace(/\/+$/, '');
const notesJa = process.argv[3] || `RiftDrop v${version} メンテナンスアップデート`;
const notesEn = process.argv[4] || `RiftDrop v${version} update`;

const manifest = {
  version,
  releaseDate: new Date().toISOString().slice(0, 10),
  notes: notesJa,
  notesEn,
  downloads: {
    'mac-arm64': `${baseUrl}/RiftDrop-v${version}-mac-arm64.dmg`,
    'mac-x64': `${baseUrl}/RiftDrop-v${version}-mac-x64.dmg`,
    'win-x64': `${baseUrl}/RiftDrop-v${version}-win-x64.zip`,
  },
};

const outDir = path.join(ROOT, 'conoha-upload');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'latest.json');
fs.writeFileSync(outFile, JSON.stringify(manifest, null, 2) + '\n', 'utf-8');
console.log(`[RiftDrop] ConoHaアップロード用マニフェストを生成しました: ${outFile}`);
