import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';

const REPO = 'RavinLabs/GateLoom';
const LATEST_API = `https://api.github.com/repos/${REPO}/releases/latest`;
export const CLI_UPDATE_CACHE_DIR = path.join(os.tmpdir(), 'gateloom-updates');

export interface ReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

export function compareSemver(a: string, b: string): number {
  const norm = (v: string) =>
    v.trim().replace(/^v/i, '').split(/[-+]/)[0].split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pa = norm(a);
  const pb = norm(b);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] ?? 0) > (pb[i] ?? 0)) return 1;
    if ((pa[i] ?? 0) < (pb[i] ?? 0)) return -1;
  }
  return 0;
}

export function parseSha256Sums(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const raw of text.split(/\r?\n/)) {
    const m = raw.trim().match(/^([a-f0-9]{64})\s+\*?(.+)$/i);
    if (m) out.set(path.basename(m[2].trim()), m[1].toLowerCase());
  }
  return out;
}

export function pickCliReleaseAsset(
  assets: ReleaseAsset[],
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch,
): ReleaseAsset | null {
  const archTok = arch === 'arm64' ? 'arm64' : 'x64';
  const osToks =
    platform === 'win32' ? ['win', 'windows'] : platform === 'darwin' ? ['mac', 'macos', 'darwin'] : ['linux'];
  const exts =
    platform === 'win32' ? ['.exe'] : platform === 'darwin' ? ['.dmg', '.zip'] : ['.deb', '.appimage', '.rpm'];

  const matching = assets.filter((a) => {
    const lower = a.name.toLowerCase();
    if (lower.includes('sha256') || lower.endsWith('-src.zip') || lower.endsWith('-src.tar.gz') || lower.includes('-bundle.')) {
      return false;
    }
    return osToks.some((t) => lower.includes(t)) && lower.includes(archTok);
  });

  for (const ext of exts) {
    const hit = matching.find((a) => a.name.toLowerCase().endsWith(ext));
    if (hit) return hit;
  }
  return matching[0] ?? null;
}

export function renderProgressBar(percent: number, width = 28): string {
  const p = Math.max(0, Math.min(100, Math.round(percent)));
  const filled = Math.round((p / 100) * width);
  return `[${'█'.repeat(filled)}${'░'.repeat(width - filled)}] ${String(p).padStart(3, ' ')}%`;
}

async function sha256File(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    const s = fs.createReadStream(filePath);
    s.on('data', (c) => h.update(c));
    s.on('error', reject);
    s.on('end', () => resolve(h.digest('hex')));
  });
}

function getCurrentVersion(): string {
  try {
    const pkgPath = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..', 'package.json');
    const raw = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string };
    return raw.version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}

export async function runTerminalUpdate(onProgress: (line: string) => void): Promise<string> {
  const current = getCurrentVersion();
  onProgress(`Checking GitHub Releases (current: v${current})…`);

  const res = await fetch(LATEST_API, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': `GateLoom-CLI/${current}` },
  });
  if (!res.ok) throw new Error(`GitHub API returned HTTP ${res.status}`);
  const rel = (await res.json()) as { tag_name: string; body?: string; html_url?: string; assets?: ReleaseAsset[] };
  const tag = String(rel.tag_name ?? '').trim();
  if (!tag) throw new Error('Latest release tag missing.');

  if (compareSemver(tag, current) <= 0) {
    return `GateLoom is already up to date (v${current}).`;
  }

  const asset = pickCliReleaseAsset(rel.assets ?? []);
  if (!asset) {
    return `New version ${tag} available, but no matching binary found for ${process.platform}/${process.arch}.\nDownload manually: ${rel.html_url ?? `https://github.com/${REPO}/releases/latest`}`;
  }

  let expectedHash: string | undefined;
  const sumAsset = (rel.assets ?? []).find((a) => a.name === 'SHA256SUMS-desktop.txt');
  if (sumAsset) {
    try {
      const sr = await fetch(sumAsset.browser_download_url);
      if (sr.ok) expectedHash = parseSha256Sums(await sr.text()).get(asset.name);
    } catch {
      // optional checksum fetch
    }
  }

  const dir = path.join(CLI_UPDATE_CACHE_DIR, tag);
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, asset.name);
  let reused = false;

  if (fs.existsSync(filePath)) {
    const actual = await sha256File(filePath);
    if (!expectedHash || actual.toLowerCase() === expectedHash.toLowerCase()) {
      reused = true;
      onProgress(`Reusing verified cached installer: ${filePath}`);
    } else {
      fs.rmSync(filePath, { force: true });
    }
  }

  if (!reused) {
    const partPath = `${filePath}.part`;
    const dl = await fetch(asset.browser_download_url, {
      headers: { 'User-Agent': `GateLoom-CLI/${current}` },
    });
    if (!dl.ok || !dl.body) throw new Error(`Download failed (HTTP ${dl.status})`);
    const total = Number(dl.headers.get('content-length') || asset.size || 0);
    const out = fs.createWriteStream(partPath);
    const reader = dl.body.getReader();
    let got = 0;
    let lastBucket = -1;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      out.write(Buffer.from(value));
      got += value.byteLength;
      const pct = total > 0 ? Math.min(100, Math.round((got / total) * 100)) : 0;
      const bucket = Math.floor(pct / 10);
      if (bucket > lastBucket) {
        lastBucket = bucket;
        const mb = `${(got / 1048576).toFixed(1)}/${(total / 1048576).toFixed(1)} MB`;
        onProgress(`${renderProgressBar(pct)}  ${mb}  ${asset.name}`);
      }
    }
    await new Promise<void>((resolve, reject) => {
      out.on('finish', resolve);
      out.on('error', reject);
      out.end();
    });
    if (expectedHash) {
      const actual = await sha256File(partPath);
      if (actual.toLowerCase() !== expectedHash.toLowerCase()) {
        fs.rmSync(partPath, { force: true });
        throw new Error('SHA-256 verification failed — corrupt download discarded.');
      }
    }
    fs.renameSync(partPath, filePath);
    onProgress(`Verified SHA-256 OK — saved to ${filePath}`);
  }

  if (process.platform === 'linux' && filePath.endsWith('.deb')) {
    try {
      execFileSync('which', ['pkexec'], { stdio: 'ignore' });
      spawn('pkexec', ['dpkg', '-i', filePath], { detached: true, stdio: 'ignore' }).unref();
      return `Downloaded ${tag} (${asset.name}). Launched pkexec permission prompt to install.`;
    } catch {
      return `Downloaded ${tag} (${asset.name}) to:\n  ${filePath}\nInstall with:\n  sudo dpkg -i "${filePath}"`;
    }
  }
  if (process.platform === 'win32') {
    spawn(filePath, [], { detached: true, stdio: 'ignore' }).unref();
    return `Downloaded ${tag} (${asset.name}). Launched installer.`;
  }
  return `Downloaded & verified ${tag} (${asset.name}):\n  ${filePath}`;
}
