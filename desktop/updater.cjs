'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');

const REPO = 'RavinLabs/GateLoom';
const LATEST_RELEASE_API = `https://api.github.com/repos/${REPO}/releases/latest`;
const CACHE_ROOT = path.join(os.tmpdir(), 'gateloom-updates');

function normalizeVersion(v) {
  return String(v || '').trim().replace(/^v/i, '');
}

function compareSemver(a, b) {
  const pa = normalizeVersion(a).split(/[-+]/)[0].split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = normalizeVersion(b).split(/[-+]/)[0].split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) > (pb[i] || 0)) return 1;
    if ((pa[i] || 0) < (pb[i] || 0)) return -1;
  }
  return 0;
}

function parseSha256Sums(text) {
  const map = new Map();
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const match = line.match(/^([a-f0-9]{64})\s+\*?(.+)$/i);
    if (!match) continue;
    map.set(path.basename(match[2].trim()), match[1].toLowerCase());
  }
  return map;
}

function computeFileSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

function detectInstallKind(platform = process.platform, env = process.env, execPath = process.execPath) {
  if (platform === 'linux') {
    if (env.APPIMAGE) return 'appimage';
    try {
      execFileSync('dpkg', ['-s', 'gateloom'], { stdio: 'ignore' });
      return 'deb';
    } catch {
      // ignore
    }
    try {
      execFileSync('rpm', ['-q', 'gateloom'], { stdio: 'ignore' });
      return 'rpm';
    } catch {
      // ignore
    }
    return 'deb';
  }
  if (platform === 'win32') {
    if (env.PORTABLE_EXECUTABLE_FILE) return 'portable';
    const lower = String(execPath || '').toLowerCase();
    if (lower.includes('\\program files\\') || lower.includes('\\program files (x86)\\')) {
      return 'nsis-machine';
    }
    return 'nsis-user';
  }
  if (platform === 'darwin') {
    return 'dmg';
  }
  return 'unknown';
}

function pickBestAsset(assets, platform = process.platform, arch = process.arch, installKind = detectInstallKind(platform)) {
  if (!Array.isArray(assets) || assets.length === 0) return null;
  const archToken = arch === 'arm64' ? 'arm64' : 'x64';
  const osTokens =
    platform === 'win32'
      ? ['win', 'windows']
      : platform === 'darwin'
        ? ['mac', 'macos', 'darwin']
        : ['linux'];

  const extPrefs =
    installKind === 'deb'
      ? ['.deb', '.appimage', '.rpm']
      : installKind === 'rpm'
        ? ['.rpm', '.appimage', '.deb']
        : installKind === 'appimage'
          ? ['.appimage', '.deb', '.rpm']
          : installKind === 'dmg'
            ? ['.dmg', '.zip']
            : installKind === 'portable' || installKind === 'nsis-user' || installKind === 'nsis-machine'
              ? ['.exe']
              : ['.deb', '.exe', '.dmg'];

  const candidates = assets.filter((a) => {
    const name = String(a?.name || '').toLowerCase();
    if (!name || name.includes('sha256') || name.endsWith('-src.zip') || name.endsWith('-src.tar.gz') || name.includes('-bundle.')) {
      return false;
    }
    return osTokens.some((t) => name.includes(t)) && name.includes(archToken);
  });

  for (const ext of extPrefs) {
    const found = candidates.find((a) => String(a.name).toLowerCase().endsWith(ext));
    if (found) return found;
  }
  return candidates[0] || null;
}

function cleanupOldCache(keepTag) {
  try {
    if (!fs.existsSync(CACHE_ROOT)) return;
    for (const entry of fs.readdirSync(CACHE_ROOT)) {
      if (entry === keepTag) continue;
      fs.rmSync(path.join(CACHE_ROOT, entry), { recursive: true, force: true });
    }
  } catch {
    // non-fatal
  }
}

function createUpdater({ currentVersion, sendEvent, quitApp }) {
  let activeAbort = null;
  let state = {
    status: 'idle', // idle | checking | available | up-to-date | downloading | ready | installing | error
    currentVersion: normalizeVersion(currentVersion),
    latestVersion: null,
    tagName: null,
    updateAvailable: false,
    releaseNotes: '',
    releaseUrl: `https://github.com/${REPO}/releases/latest`,
    assetName: null,
    assetUrl: null,
    assetSize: 0,
    expectedSha256: null,
    installKind: detectInstallKind(),
    cachedPath: null,
    cached: false,
    percent: 0,
    transferred: 0,
    total: 0,
    bytesPerSec: 0,
    error: null,
  };

  function emit(patch) {
    state = { ...state, ...patch };
    sendEvent?.('gateloom:updater-state', state);
    return state;
  }

  async function verifyCachedAsset(tagName, assetName, expectedSha256) {
    if (!tagName || !assetName) return null;
    const filePath = path.join(CACHE_ROOT, tagName, assetName);
    if (!fs.existsSync(filePath)) return null;
    try {
      const actual = await computeFileSha256(filePath);
      if (expectedSha256 && actual.toLowerCase() !== expectedSha256.toLowerCase()) {
        fs.rmSync(filePath, { force: true });
        return null;
      }
      return filePath;
    } catch {
      return null;
    }
  }

  async function check() {
    emit({ status: 'checking', error: null });
    try {
      const res = await fetch(LATEST_RELEASE_API, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': `GateLoom/${currentVersion}` },
      });
      if (!res.ok) throw new Error(`GitHub API returned HTTP ${res.status}`);
      const rel = await res.json();
      const tagName = String(rel.tag_name || '').trim();
      const latestVersion = normalizeVersion(tagName);
      const updateAvailable = Boolean(latestVersion && compareSemver(latestVersion, currentVersion) > 0);
      const installKind = detectInstallKind();
      const asset = pickBestAsset(rel.assets || [], process.platform, process.arch, installKind);
      let expectedSha256 = null;

      const sumAsset = (rel.assets || []).find((a) => String(a.name || '') === 'SHA256SUMS-desktop.txt');
      if (sumAsset?.browser_download_url && asset?.name) {
        try {
          const sumRes = await fetch(sumAsset.browser_download_url);
          if (sumRes.ok) {
            const sums = parseSha256Sums(await sumRes.text());
            expectedSha256 = sums.get(asset.name) || null;
          }
        } catch {
          // optional checksum fetch failure handled cleanly
        }
      }

      const cachedPath = updateAvailable && asset ? await verifyCachedAsset(tagName, asset.name, expectedSha256) : null;
      return emit({
        status: !updateAvailable ? 'up-to-date' : cachedPath ? 'ready' : 'available',
        latestVersion: latestVersion || state.currentVersion,
        tagName,
        updateAvailable,
        releaseNotes: String(rel.body || ''),
        releaseUrl: String(rel.html_url || state.releaseUrl),
        assetName: asset?.name || null,
        assetUrl: asset?.browser_download_url || null,
        assetSize: Number(asset?.size || 0),
        expectedSha256,
        installKind,
        cachedPath,
        cached: Boolean(cachedPath),
        percent: cachedPath ? 100 : 0,
        transferred: cachedPath ? Number(asset?.size || 0) : 0,
        total: Number(asset?.size || 0),
        bytesPerSec: 0,
        error: null,
      });
    } catch (err) {
      return emit({ status: 'error', error: err instanceof Error ? err.message : String(err) });
    }
  }

  async function download({ autoInstall = true } = {}) {
    if (state.status === 'downloading') return state;
    if (!state.updateAvailable || !state.assetUrl || !state.assetName || !state.tagName) {
      await check();
    }
    if (!state.updateAvailable || !state.assetUrl || !state.assetName || !state.tagName) {
      return state;
    }

    const existing = await verifyCachedAsset(state.tagName, state.assetName, state.expectedSha256);
    if (existing) {
      emit({ status: 'ready', cachedPath: existing, cached: true, percent: 100, transferred: state.assetSize, total: state.assetSize, error: null });
      if (autoInstall) return install();
      return state;
    }

    const dir = path.join(CACHE_ROOT, state.tagName);
    fs.mkdirSync(dir, { recursive: true });
    const finalPath = path.join(dir, state.assetName);
    const partPath = `${finalPath}.part`;

    activeAbort = new AbortController();
    emit({ status: 'downloading', percent: 0, transferred: 0, total: state.assetSize, bytesPerSec: 0, error: null });

    try {
      const res = await fetch(state.assetUrl, {
        headers: { 'User-Agent': `GateLoom/${currentVersion}` },
        signal: activeAbort.signal,
      });
      if (!res.ok || !res.body) throw new Error(`Download failed (HTTP ${res.status})`);
      const total = Number(res.headers.get('content-length') || state.assetSize || 0);
      const out = fs.createWriteStream(partPath);
      const reader = res.body.getReader();
      let transferred = 0;
      const started = Date.now();
      let lastEmit = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        out.write(Buffer.from(value));
        transferred += value.byteLength;
        const now = Date.now();
        if (now - lastEmit >= 120 || (total > 0 && transferred >= total)) {
          lastEmit = now;
          const elapsedSec = Math.max(0.1, (now - started) / 1000);
          emit({
            status: 'downloading',
            transferred,
            total,
            percent: total > 0 ? Math.min(100, Math.round((transferred / total) * 100)) : 0,
            bytesPerSec: Math.round(transferred / elapsedSec),
          });
        }
      }

      await new Promise((resolve, reject) => {
        out.on('finish', resolve);
        out.on('error', reject);
        out.end();
      });

      if (state.expectedSha256) {
        const actual = await computeFileSha256(partPath);
        if (actual.toLowerCase() !== state.expectedSha256.toLowerCase()) {
          fs.rmSync(partPath, { force: true });
          throw new Error('SHA-256 verification failed — corrupt download discarded.');
        }
      }

      fs.renameSync(partPath, finalPath);
      fs.writeFileSync(
        `${finalPath}.meta.json`,
        JSON.stringify({ version: state.latestVersion, tagName: state.tagName, sha256: state.expectedSha256, downloadedAt: new Date().toISOString() }, null, 2),
      );
      cleanupOldCache(state.tagName);
      activeAbort = null;
      emit({ status: 'ready', cachedPath: finalPath, cached: true, percent: 100, transferred, total: total || transferred, bytesPerSec: 0, error: null });
      if (autoInstall) return install();
      return state;
    } catch (err) {
      activeAbort = null;
      fs.rmSync(partPath, { force: true });
      if (err && err.name === 'AbortError') {
        return emit({ status: 'available', percent: 0, transferred: 0, bytesPerSec: 0, error: null });
      }
      return emit({ status: 'error', bytesPerSec: 0, error: err instanceof Error ? err.message : String(err) });
    }
  }

  function cancel() {
    if (activeAbort) {
      activeAbort.abort();
      activeAbort = null;
    }
    return state;
  }

  async function install() {
    const filePath = state.cachedPath && fs.existsSync(state.cachedPath)
      ? state.cachedPath
      : await verifyCachedAsset(state.tagName, state.assetName, state.expectedSha256);
    if (!filePath) {
      return emit({ status: 'error', error: 'No verified installer cached. Download the update first.' });
    }
    emit({ status: 'installing', error: null });

    try {
      const kind = state.installKind;
      if (process.platform === 'linux') {
        if (kind === 'appimage' && process.env.APPIMAGE) {
          fs.chmodSync(filePath, 0o755);
          const target = process.env.APPIMAGE;
          fs.copyFileSync(filePath, `${target}.new`);
          fs.chmodSync(`${target}.new`, 0o755);
          fs.renameSync(`${target}.new`, target);
          spawn(target, [], { detached: true, stdio: 'ignore' }).unref();
          quitApp?.();
          return state;
        }
        if (kind === 'deb') {
          const child = spawn('pkexec', ['dpkg', '-i', filePath], { detached: true, stdio: 'ignore' });
          child.unref();
          return state;
        }
        if (kind === 'rpm') {
          const child = spawn('pkexec', ['rpm', '-Uvh', '--replacepkgs', filePath], { detached: true, stdio: 'ignore' });
          child.unref();
          return state;
        }
      } else if (process.platform === 'win32') {
        const child = spawn(filePath, [], { detached: true, stdio: 'ignore' });
        child.unref();
        setTimeout(() => quitApp?.(), 800);
        return state;
      } else if (process.platform === 'darwin') {
        const mountOut = execFileSync('hdiutil', ['attach', '-nobrowse', '-readonly', filePath], { encoding: 'utf8' });
        const match = mountOut.match(/\/Volumes\/[^\r\n]+/);
        if (match) {
          const vol = match[0].trim();
          const cmd = `cp -R "${vol}/GateLoom.app" /Applications/ && hdiutil detach "${vol}"`;
          spawn('osascript', ['-e', `do shell script "${cmd.replace(/"/g, '\\"')}" with administrator privileges`], { detached: true, stdio: 'ignore' }).unref();
          setTimeout(() => quitApp?.(), 1000);
        }
        return state;
      }
      return emit({ status: 'ready', error: `Unsupported auto-install format (${kind}). Installer saved at: ${filePath}` });
    } catch (err) {
      return emit({ status: 'error', error: err instanceof Error ? err.message : String(err) });
    }
  }

  return {
    getState: () => state,
    check,
    download,
    cancel,
    install,
  };
}

module.exports = {
  CACHE_ROOT,
  compareSemver,
  parseSha256Sums,
  computeFileSha256,
  detectInstallKind,
  pickBestAsset,
  createUpdater,
};
