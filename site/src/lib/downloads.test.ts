import { describe, expect, it } from 'vitest';
import {
  detectClientPlatformFromStrings,
  groupReleaseAssets,
  hasDesktopInstallers,
  parseDesktopAsset,
  pickRecommendedAsset,
} from './downloads';
import type { GitHubReleaseAsset } from './github';

function asset(name: string, size = 100_000_000): GitHubReleaseAsset {
  return {
    name,
    browser_download_url: `https://github.com/RavinLabs/GateLoom/releases/download/v0.92.0/${name}`,
    size,
    download_count: 10,
    content_type: 'application/octet-stream',
  };
}

const ALL_ASSETS: GitHubReleaseAsset[] = [
  asset('GateLoom-0.92.0-linux-aarch64.rpm'),
  asset('GateLoom-0.92.0-linux-amd64.deb'),
  asset('GateLoom-0.92.0-linux-arm64.AppImage'),
  asset('GateLoom-0.92.0-linux-arm64.deb'),
  asset('GateLoom-0.92.0-linux-x86_64.AppImage'),
  asset('GateLoom-0.92.0-linux-x86_64.rpm'),
  asset('GateLoom-0.92.0-mac-arm64.dmg'),
  asset('GateLoom-0.92.0-mac-arm64.zip'),
  asset('GateLoom-0.92.0-mac-x64.dmg'),
  asset('GateLoom-0.92.0-mac-x64.zip'),
  asset('GateLoom-0.92.0-win-arm64.exe'),
  asset('GateLoom-0.92.0-win-x64.exe'),
  asset('gateloom-v0.92.0-bundle.tar.gz', 2_000_000),
  asset('gateloom-v0.92.0-bundle.zip', 2_400_000),
  asset('gateloom-v0.92.0-src.tar.gz', 28_000_000),
  asset('SHA256SUMS-desktop.txt', 1_200),
  asset('SHA256SUMS.txt', 400),
];

describe('detectClientPlatformFromStrings', () => {
  it('detects Linux x64 Ubuntu/Debian as deb', () => {
    const res = detectClientPlatformFromStrings(
      'Mozilla/5.0 (X11; Ubuntu; Linux x86_64) AppleWebKit/537.36 Chrome/130.0',
      'Linux x86_64',
    );
    expect(res.os).toBe('linux');
    expect(res.arch).toBe('x64');
    expect(res.preferredLinuxFormat).toBe('deb');
  });

  it('detects Fedora Linux x64 as rpm', () => {
    const res = detectClientPlatformFromStrings(
      'Mozilla/5.0 (X11; Fedora; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0',
      'Linux x86_64',
    );
    expect(res.os).toBe('linux');
    expect(res.arch).toBe('x64');
    expect(res.preferredLinuxFormat).toBe('rpm');
  });

  it('detects Windows ARM64 via high-entropy arch hint', () => {
    const res = detectClientPlatformFromStrings(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      'Windows',
      'arm64',
    );
    expect(res.os).toBe('windows');
    expect(res.arch).toBe('arm64');
  });

  it('detects macOS Intel vs Apple Silicon via hint', () => {
    const arm = detectClientPlatformFromStrings('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'macOS', 'arm');
    expect(arm.os).toBe('macos');
    expect(arm.arch).toBe('arm64');

    const x64 = detectClientPlatformFromStrings('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'macOS', 'x86');
    expect(x64.os).toBe('macos');
    expect(x64.arch).toBe('x64');
  });
});

describe('pickRecommendedAsset', () => {
  it('picks linux amd64 deb for Ubuntu x64', () => {
    const picked = pickRecommendedAsset(ALL_ASSETS, {
      os: 'linux',
      arch: 'x64',
      preferredLinuxFormat: 'deb',
      label: 'Linux · x64',
    });
    expect(picked?.asset.name).toBe('GateLoom-0.92.0-linux-amd64.deb');
  });

  it('picks linux aarch64 rpm for Fedora ARM64', () => {
    const picked = pickRecommendedAsset(ALL_ASSETS, {
      os: 'linux',
      arch: 'arm64',
      preferredLinuxFormat: 'rpm',
      label: 'Linux · ARM64',
    });
    expect(picked?.asset.name).toBe('GateLoom-0.92.0-linux-aarch64.rpm');
  });

  it('picks windows arm64 exe for Windows ARM64', () => {
    const picked = pickRecommendedAsset(ALL_ASSETS, {
      os: 'windows',
      arch: 'arm64',
      preferredLinuxFormat: 'deb',
      label: 'Windows · ARM64',
    });
    expect(picked?.asset.name).toBe('GateLoom-0.92.0-win-arm64.exe');
  });

  it('picks macOS arm64 dmg for Apple Silicon', () => {
    const picked = pickRecommendedAsset(ALL_ASSETS, {
      os: 'macos',
      arch: 'arm64',
      preferredLinuxFormat: 'deb',
      label: 'macOS · ARM64',
    });
    expect(picked?.asset.name).toBe('GateLoom-0.92.0-mac-arm64.dmg');
  });
});

describe('groupReleaseAssets & parseDesktopAsset', () => {
  it('groups all 12 installers into linux, windows, macos plus archives and checksums', () => {
    expect(hasDesktopInstallers(ALL_ASSETS)).toBe(true);
    const grouped = groupReleaseAssets(ALL_ASSETS);
    expect(grouped.linux).toHaveLength(6);
    expect(grouped.windows).toHaveLength(2);
    expect(grouped.macos).toHaveLength(4);
    expect(grouped.archives).toHaveLength(3);
    expect(grouped.checksums).toHaveLength(2);
    expect(parseDesktopAsset(asset('GateLoom-0.92.0-linux-x86_64.AppImage')).formatLabel).toBe('.AppImage');
  });
});
