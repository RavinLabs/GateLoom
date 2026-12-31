import type { GitHubReleaseAsset } from './github';

export type ClientOs = 'linux' | 'windows' | 'macos' | 'unknown';
export type ClientArch = 'x64' | 'arm64' | 'unknown';
export type AssetFormat =
  | 'deb'
  | 'rpm'
  | 'appimage'
  | 'exe'
  | 'dmg'
  | 'zip'
  | 'bundle'
  | 'source'
  | 'checksum'
  | 'other';

export interface ClientPlatform {
  os: ClientOs;
  arch: ClientArch;
  preferredLinuxFormat: 'deb' | 'rpm' | 'appimage';
  label: string;
}

export interface ParsedAsset {
  asset: GitHubReleaseAsset;
  os: ClientOs | 'any';
  arch: ClientArch | 'any';
  format: AssetFormat;
  formatLabel: string;
  archLabel: string;
  title: string;
  description: string;
  isDesktopInstaller: boolean;
}

export interface GroupedAssets {
  linux: ParsedAsset[];
  windows: ParsedAsset[];
  macos: ParsedAsset[];
  archives: ParsedAsset[];
  checksums: ParsedAsset[];
}

interface NavigatorUADataLike {
  platform?: string;
  getHighEntropyValues?: (hints: string[]) => Promise<{ architecture?: string; platform?: string }>;
}

const DESKTOP_EXT_RE = /\.(exe|dmg|appimage|deb|rpm)$/i;

export function hasDesktopInstallers(assets: GitHubReleaseAsset[]): boolean {
  return assets.some((a) => DESKTOP_EXT_RE.test(a.name));
}

export function formatOsLabel(os: ClientOs): string {
  switch (os) {
    case 'windows':
      return 'Windows';
    case 'macos':
      return 'macOS';
    case 'linux':
      return 'Linux';
    default:
      return 'Desktop';
  }
}

export function formatArchLabel(arch: ClientArch | 'any'): string {
  switch (arch) {
    case 'arm64':
      return 'ARM64';
    case 'x64':
      return 'x64';
    default:
      return 'Universal';
  }
}

export function buildPlatformLabel(os: ClientOs, arch: ClientArch): string {
  if (os === 'unknown') return 'Auto-detect';
  return arch === 'unknown' ? formatOsLabel(os) : `${formatOsLabel(os)} · ${formatArchLabel(arch)}`;
}

export function detectClientPlatformFromStrings(
  userAgent: string,
  platform = '',
  archHint = '',
): ClientPlatform {
  const ua = userAgent.toLowerCase();
  const plat = platform.toLowerCase();
  const hint = archHint.toLowerCase();

  let os: ClientOs = 'unknown';
  if (/win/.test(plat) || /windows|win64|win32|wow64/.test(ua)) {
    os = 'windows';
  } else if (/mac/.test(plat) || /macintosh|mac os x/.test(ua)) {
    os = 'macos';
  } else if (/linux|x11|cros/.test(plat) || (/linux|ubuntu|debian|fedora|arch|opensuse|centos/.test(ua) && !/android/.test(ua))) {
    os = 'linux';
  }

  let arch: ClientArch = 'unknown';
  if (/^(arm|arm64|aarch64)$/.test(hint) || /arm64|aarch64|armv8/.test(hint) || /arm64|aarch64|armv8/.test(ua) || /arm64|aarch64/.test(plat)) {
    arch = 'arm64';
  } else if (/x86_64|x64|amd64|x86|wow64|win64/.test(hint) || /x86_64|x64|amd64|wow64|win64/.test(ua) || /x86_64|amd64|win32/.test(plat)) {
    arch = 'x64';
  }

  let preferredLinuxFormat: 'deb' | 'rpm' | 'appimage' = 'deb';
  if (/fedora|rhel|centos|rocky|alma|opensuse|suse|nobara|bazzite/.test(ua)) {
    preferredLinuxFormat = 'rpm';
  } else if (/ubuntu|debian|mint|pop!_os|elementary|zorin|kali|raspbian/.test(ua)) {
    preferredLinuxFormat = 'deb';
  }

  // On macOS, modern Chromium/Safari report "MacIntel" in navigator.platform even on Apple Silicon;
  // leave arch as 'unknown' unless an entropy hint says arm64/x64 so callers can prefer arm64 safely.
  return {
    os,
    arch,
    preferredLinuxFormat,
    label: buildPlatformLabel(os, arch),
  };
}

export async function detectClientPlatform(): Promise<ClientPlatform> {
  if (typeof navigator === 'undefined') {
    return { os: 'unknown', arch: 'unknown', preferredLinuxFormat: 'deb', label: 'Desktop' };
  }

  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  let archHint = '';
  let platHint = platform;

  const uaData = (navigator as Navigator & { userAgentData?: NavigatorUADataLike }).userAgentData;
  if (uaData) {
    if (uaData.platform) platHint = uaData.platform;
    if (typeof uaData.getHighEntropyValues === 'function') {
      try {
        const high = await uaData.getHighEntropyValues(['architecture', 'platform']);
        if (high.architecture) archHint = high.architecture;
        if (high.platform) platHint = high.platform;
      } catch {
        // Ignore denied entropy hints and fall back to UA string.
      }
    }
  }

  const detected = detectClientPlatformFromStrings(ua, platHint, archHint);
  // Most modern Macs are Apple Silicon; only default when UA/entropy gave no arch.
  if (detected.os === 'macos' && detected.arch === 'unknown') {
    return {
      ...detected,
      arch: 'arm64',
      label: buildPlatformLabel('macos', 'arm64'),
    };
  }
  if ((detected.os === 'linux' || detected.os === 'windows') && detected.arch === 'unknown') {
    return {
      ...detected,
      arch: 'x64',
      label: buildPlatformLabel(detected.os, 'x64'),
    };
  }
  return detected;
}

function detectAssetArch(name: string): ClientArch | 'any' {
  const lower = name.toLowerCase();
  if (/arm64|aarch64/.test(lower)) return 'arm64';
  if (/x86_64|amd64|x64/.test(lower)) return 'x64';
  return 'any';
}

export function parseDesktopAsset(asset: GitHubReleaseAsset): ParsedAsset {
  const lower = asset.name.toLowerCase();
  const arch = detectAssetArch(lower);
  const archLabel = formatArchLabel(arch);

  if (/checksum|sha256sums/i.test(lower)) {
    return {
      asset,
      os: 'any',
      arch: 'any',
      format: 'checksum',
      formatLabel: 'SHA-256',
      archLabel: 'All files',
      title: lower.includes('desktop') ? 'Desktop checksums' : 'Release checksums',
      description: 'Verify download integrity with sha256sum -c',
      isDesktopInstaller: false,
    };
  }
  if (/-bundle\./i.test(lower)) {
    return {
      asset,
      os: 'any',
      arch: 'any',
      format: 'bundle',
      formatLabel: lower.endsWith('.zip') ? 'ZIP' : 'TAR.GZ',
      archLabel: 'Node 22+',
      title: 'CLI + Web bundle',
      description: 'Prebuilt server CLI, TUI, and Web SPA archive',
      isDesktopInstaller: false,
    };
  }
  if (/-src\./i.test(lower)) {
    return {
      asset,
      os: 'any',
      arch: 'any',
      format: 'source',
      formatLabel: lower.endsWith('.zip') ? 'ZIP' : 'TAR.GZ',
      archLabel: 'Source',
      title: 'Source archive',
      description: 'Full GateLoom repository source code snapshot',
      isDesktopInstaller: false,
    };
  }
  if (lower.endsWith('.deb')) {
    return {
      asset,
      os: 'linux',
      arch,
      format: 'deb',
      formatLabel: '.deb',
      archLabel,
      title: `Linux Debian / Ubuntu (${archLabel})`,
      description: 'Ubuntu, Debian, Linux Mint, Pop!_OS — installs via apt / dpkg',
      isDesktopInstaller: true,
    };
  }
  if (lower.endsWith('.rpm')) {
    return {
      asset,
      os: 'linux',
      arch,
      format: 'rpm',
      formatLabel: '.rpm',
      archLabel,
      title: `Linux Fedora / RHEL (${archLabel})`,
      description: 'Fedora, RHEL, CentOS, openSUSE — installs via dnf / rpm',
      isDesktopInstaller: true,
    };
  }
  if (lower.endsWith('.appimage')) {
    return {
      asset,
      os: 'linux',
      arch,
      format: 'appimage',
      formatLabel: '.AppImage',
      archLabel,
      title: `Linux AppImage (${archLabel})`,
      description: 'Portable universal binary — chmod +x and run, no root needed',
      isDesktopInstaller: true,
    };
  }
  if (lower.endsWith('.exe')) {
    return {
      asset,
      os: 'windows',
      arch,
      format: 'exe',
      formatLabel: '.exe',
      archLabel,
      title: `Windows Installer (${archLabel})`,
      description: 'NSIS setup wizard with per-user or all-users install',
      isDesktopInstaller: true,
    };
  }
  if (lower.endsWith('.dmg')) {
    return {
      asset,
      os: 'macos',
      arch,
      format: 'dmg',
      formatLabel: '.dmg',
      archLabel,
      title: `macOS Disk Image (${arch === 'arm64' ? 'Apple Silicon' : arch === 'x64' ? 'Intel' : archLabel})`,
      description: arch === 'arm64' ? 'M1 / M2 / M3 / M4 Macs — drag to Applications' : 'Intel-based Macs — drag to Applications',
      isDesktopInstaller: true,
    };
  }
  if (/mac|darwin/.test(lower) && lower.endsWith('.zip')) {
    return {
      asset,
      os: 'macos',
      arch,
      format: 'zip',
      formatLabel: '.zip',
      archLabel,
      title: `macOS Archive (${arch === 'arm64' ? 'Apple Silicon' : arch === 'x64' ? 'Intel' : archLabel})`,
      description: 'Compressed GateLoom.app bundle for manual install',
      isDesktopInstaller: true,
    };
  }

  return {
    asset,
    os: 'any',
    arch,
    format: 'other',
    formatLabel: 'File',
    archLabel,
    title: asset.name,
    description: 'Release asset hosted on GitHub',
    isDesktopInstaller: false,
  };
}

export function groupReleaseAssets(assets: GitHubReleaseAsset[]): GroupedAssets {
  const parsed = assets.map(parseDesktopAsset);
  const formatOrder: Record<AssetFormat, number> = {
    deb: 0,
    rpm: 1,
    appimage: 2,
    exe: 0,
    dmg: 0,
    zip: 1,
    bundle: 0,
    source: 1,
    checksum: 0,
    other: 9,
  };
  const archOrder = (a: ClientArch | 'any') => (a === 'x64' ? 0 : a === 'arm64' ? 1 : 2);
  const sortItems = (items: ParsedAsset[]) =>
    items.sort((a, b) => formatOrder[a.format] - formatOrder[b.format] || archOrder(a.arch) - archOrder(b.arch));

  return {
    linux: sortItems(parsed.filter((p) => p.os === 'linux')),
    windows: sortItems(parsed.filter((p) => p.os === 'windows')),
    macos: sortItems(parsed.filter((p) => p.os === 'macos')),
    archives: sortItems(parsed.filter((p) => p.format === 'bundle' || p.format === 'source' || p.format === 'other')),
    checksums: parsed.filter((p) => p.format === 'checksum'),
  };
}

export function pickRecommendedAsset(
  assets: GitHubReleaseAsset[],
  client: ClientPlatform,
): ParsedAsset | null {
  const installers = assets.map(parseDesktopAsset).filter((p) => p.isDesktopInstaller);
  if (installers.length === 0) return null;

  const sameOs = client.os === 'unknown' ? installers : installers.filter((p) => p.os === client.os);
  if (sameOs.length === 0) {
    return installers.find((p) => p.format === 'exe' && p.arch === 'x64') ?? installers[0];
  }

  const targetArch: ClientArch = client.arch === 'unknown'
    ? (client.os === 'macos' ? 'arm64' : 'x64')
    : client.arch;

  const sameArch = sameOs.filter((p) => p.arch === targetArch);
  const pool = sameArch.length > 0 ? sameArch : sameOs;

  if (client.os === 'linux') {
    return (
      pool.find((p) => p.format === client.preferredLinuxFormat) ??
      pool.find((p) => p.format === 'deb') ??
      pool.find((p) => p.format === 'appimage') ??
      pool.find((p) => p.format === 'rpm') ??
      pool[0]
    );
  }
  if (client.os === 'macos') {
    return pool.find((p) => p.format === 'dmg') ?? pool[0];
  }
  if (client.os === 'windows') {
    return pool.find((p) => p.format === 'exe') ?? pool[0];
  }
  return pool[0];
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[index]}`;
}
