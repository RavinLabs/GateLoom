import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface CliAuthState {
  serverUrl: string;
  token: string;
  savedAt: string;
}

function authFilePath(homeDir = os.homedir()): string {
  return path.join(homeDir, '.gateloom', 'cli-auth.json');
}

export function loadCliAuth(homeDir = os.homedir()): CliAuthState | null {
  try {
    const file = authFilePath(homeDir);
    if (!fs.existsSync(file)) return null;
    const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<CliAuthState>;
    if (typeof raw.serverUrl !== 'string' || typeof raw.token !== 'string' || !raw.token.trim()) return null;
    return { serverUrl: raw.serverUrl, token: raw.token.trim(), savedAt: String(raw.savedAt ?? '') };
  } catch {
    return null;
  }
}

export function saveCliAuth(serverUrl: string, token: string, homeDir = os.homedir()): string {
  const dir = path.join(homeDir, '.gateloom');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = authFilePath(homeDir);
  const payload: CliAuthState = {
    serverUrl: serverUrl.replace(/\/$/, ''),
    token: token.trim(),
    savedAt: new Date().toISOString(),
  };
  fs.writeFileSync(file, JSON.stringify(payload, null, 2) + '\n', { mode: 0o600 });
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    // ignore non-POSIX fs
  }
  return file;
}

export function clearCliAuth(homeDir = os.homedir()): boolean {
  try {
    const file = authFilePath(homeDir);
    if (!fs.existsSync(file)) return false;
    fs.unlinkSync(file);
    return true;
  } catch {
    return false;
  }
}
