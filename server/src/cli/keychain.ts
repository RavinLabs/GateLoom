import { spawnSync } from 'node:child_process';

const SERVICE = 'com.ravinlabs.gateloom';
const ACCOUNT = 'llm-api-key';

export interface KeychainResult {
  backend: 'macos-keychain' | 'linux-secret-tool' | 'none';
  stored: boolean;
}

/** Detects whether a native OS keychain CLI is available (no native C++ addons needed). */
export function detectKeychainBackend(platform: NodeJS.Platform = process.platform): KeychainResult['backend'] {
  if (platform === 'darwin') {
    const r = spawnSync('security', ['-h'], { encoding: 'utf8' });
    return r.error ? 'none' : 'macos-keychain';
  }
  if (platform === 'linux') {
    const r = spawnSync('secret-tool', ['--version'], { encoding: 'utf8' });
    return r.error || r.status !== 0 ? 'none' : 'linux-secret-tool';
  }
  return 'none';
}

export function getKeychainSecret(service = SERVICE, account = ACCOUNT, platform: NodeJS.Platform = process.platform): string | null {
  const backend = detectKeychainBackend(platform);
  if (backend === 'macos-keychain') {
    const r = spawnSync('security', ['find-generic-password', '-s', service, '-a', account, '-w'], { encoding: 'utf8' });
    if (r.error || r.status !== 0) return null;
    const val = (r.stdout ?? '').trim();
    return val || null;
  }
  if (backend === 'linux-secret-tool') {
    const r = spawnSync('secret-tool', ['lookup', 'service', service, 'account', account], { encoding: 'utf8' });
    if (r.error || r.status !== 0) return null;
    const val = (r.stdout ?? '').trim();
    return val || null;
  }
  return null;
}

export function setKeychainSecret(value: string, service = SERVICE, account = ACCOUNT, platform: NodeJS.Platform = process.platform): KeychainResult {
  const backend = detectKeychainBackend(platform);
  if (!value.trim() || backend === 'none') return { backend, stored: false };
  if (backend === 'macos-keychain') {
    const r = spawnSync('security', ['add-generic-password', '-U', '-s', service, '-a', account, '-w', value.trim()], { encoding: 'utf8' });
    return { backend, stored: !r.error && r.status === 0 };
  }
  if (backend === 'linux-secret-tool') {
    const r = spawnSync('secret-tool', ['store', '--label', 'GateLoom LLM API Key', 'service', service, 'account', account], {
      input: value.trim(),
      encoding: 'utf8',
    });
    return { backend, stored: !r.error && r.status === 0 };
  }
  return { backend: 'none', stored: false };
}

export function deleteKeychainSecret(service = SERVICE, account = ACCOUNT, platform: NodeJS.Platform = process.platform): boolean {
  const backend = detectKeychainBackend(platform);
  if (backend === 'macos-keychain') {
    const r = spawnSync('security', ['delete-generic-password', '-s', service, '-a', account], { encoding: 'utf8' });
    return !r.error && r.status === 0;
  }
  if (backend === 'linux-secret-tool') {
    const r = spawnSync('secret-tool', ['clear', 'service', service, 'account', account], { encoding: 'utf8' });
    return !r.error && r.status === 0;
  }
  return false;
}
