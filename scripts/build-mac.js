const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const PRODUCT = (pkg.build && pkg.build.productName) || 'RiftDrop';
const VERSION = pkg.version || '1.5.3';
const DIST_DIR = path.join(ROOT, 'dist');

function detachStaleVolumes() {
  try {
    const vols = fs.readdirSync('/Volumes').filter((v) => v.toLowerCase().startsWith(PRODUCT.toLowerCase()));
    for (const v of vols) {
      spawnSync('hdiutil', ['detach', '-force', path.join('/Volumes', v)], { stdio: 'ignore' });
    }
  } catch (_) {}
}

function installFfmpegForArch(arch) {
  const ffmpegDir = path.join(ROOT, 'node_modules', 'ffmpeg-static');
  const installScript = path.join(ffmpegDir, 'install.js');
  if (!fs.existsSync(installScript)) return;

  const binPath = path.join(ffmpegDir, 'ffmpeg');
  try {
    if (fs.existsSync(binPath)) fs.unlinkSync(binPath);
  } catch (_) {}

  console.log(`[RiftDrop] ffmpeg-static (${arch}) を準備しています...`);
  const env = Object.assign({}, process.env, {
    npm_config_platform: 'darwin',
    npm_config_arch: arch,
  });
  execFileSync(process.execPath, [installScript], {
    cwd: ffmpegDir,
    env,
    stdio: 'inherit',
  });
}

function buildDmgFallback(arch, appDirName, outDmgPath) {
  const appPath = path.join(DIST_DIR, appDirName, `${PRODUCT}.app`);
  if (!fs.existsSync(appPath)) {
    throw new Error(`フォールバック元の .app が見つかりません: ${appPath}`);
  }
  console.log(`[RiftDrop] hdiutil 直接パッケージ方式で ${path.basename(outDmgPath)} を生成します...`);
  detachStaleVolumes();

  const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), `riftdrop-dmg-${arch}-`));
  try {
    execFileSync('/usr/bin/ditto', [appPath, path.join(stageDir, `${PRODUCT}.app`)], { stdio: 'inherit' });
    fs.symlinkSync('/Applications', path.join(stageDir, 'Applications'));

    if (fs.existsSync(outDmgPath)) fs.unlinkSync(outDmgPath);

    const volName = `${PRODUCT} v${VERSION} (${arch})`;
    const r = spawnSync(
      'hdiutil',
      ['create', '-volname', volName, '-srcfolder', stageDir, '-ov', '-format', 'UDZO', '-fs', 'APFS', outDmgPath],
      { stdio: 'inherit' }
    );
    if (r.status !== 0) {
      const r2 = spawnSync(
        'hdiutil',
        ['create', '-volname', volName, '-srcfolder', stageDir, '-ov', '-format', 'UDZO', outDmgPath],
        { stdio: 'inherit' }
      );
      if (r2.status !== 0) {
        throw new Error(`hdiutil create failed with exit code ${r2.status}`);
      }
    }
    console.log(`[RiftDrop] フォールバック生成完了: ${outDmgPath}`);
  } finally {
    fs.rmSync(stageDir, { recursive: true, force: true });
  }
}

function buildSingleArch(arch) {
  const appDirName = arch === 'arm64' ? 'mac-arm64' : 'mac';
  const outDmgName = `${PRODUCT}-v${VERSION}-mac-${arch}.dmg`;
  const outDmgPath = path.join(DIST_DIR, outDmgName);

  detachStaleVolumes();
  installFfmpegForArch(arch);

  const baseBuild = JSON.parse(JSON.stringify(pkg.build || {}));
  baseBuild.forceCodeSigning = false;
  baseBuild.mac = Object.assign({}, baseBuild.mac || {}, {
    identity: null,
    target: [{ target: 'dmg', arch: [arch] }],
  });
  baseBuild.dmg = Object.assign({}, baseBuild.dmg || {}, {
    title: `${PRODUCT} v${VERSION} (${arch})`,
    artifactName: '${productName}-v${version}-mac-${arch}.${ext}',
    writeUpdateInfo: false,
  });

  const cfgPath = path.join(ROOT, `.eb-config-${arch}.json`);
  fs.writeFileSync(cfgPath, JSON.stringify(baseBuild, null, 2), 'utf8');

  const ebBin = path.join(ROOT, 'node_modules', '.bin', 'electron-builder');
  const env = Object.assign({}, process.env, {
    CSC_IDENTITY_AUTO_DISCOVERY: 'false',
  });

  console.log(`\n[RiftDrop] v${VERSION} (macOS ${arch}) をビルドします...`);
  try {
    const res = spawnSync(
      ebBin,
      ['--mac', `--${arch}`, '--config', cfgPath, '--publish', 'never'],
      { cwd: ROOT, env, stdio: 'inherit' }
    );

    if (res.status !== 0 || !fs.existsSync(outDmgPath)) {
      console.warn(`[RiftDrop] DMG変換で一時エラーが発生したため直接生成へ切り替えます (${arch})`);
      buildDmgFallback(arch, appDirName, outDmgPath);
    } else {
      console.log(`[RiftDrop] ビルド完了: dist/${outDmgName}`);
    }
  } finally {
    detachStaleVolumes();
    try {
      if (fs.existsSync(cfgPath)) fs.unlinkSync(cfgPath);
    } catch (_) {}
  }
}

function main() {
  const mode = (process.argv[2] || 'all').toLowerCase();
  const arches = mode === 'arm64' ? ['arm64'] : mode === 'x64' ? ['x64'] : ['arm64', 'x64'];

  fs.mkdirSync(DIST_DIR, { recursive: true });
  detachStaleVolumes();

  for (const arch of arches) {
    buildSingleArch(arch);
  }

  const hostArch = process.arch === 'arm64' ? 'arm64' : 'x64';
  if (arches[arches.length - 1] !== hostArch) {
    installFfmpegForArch(hostArch);
  }

  console.log('\n[RiftDrop] すべての Mac ビルドが完了しました！');
}

main();
