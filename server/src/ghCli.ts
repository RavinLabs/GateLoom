import { spawnSync } from 'node:child_process';

/**
 * Native GitHub CLI (`gh`) detection — no shell, identical on Windows and Linux.
 * Used by doctor/composer so users with `gh` installed + authenticated get
 * native repo access without pasting tokens anywhere.
 */

export interface GhStatus {
  available: boolean;
  version?: string;
  authenticated: boolean;
  login?: string;
  host?: string;
  detail: string;
}

/** Pure parser for `gh auth status` output (stdout+stderr combined by caller). */
export function parseGhAuthStatus(output: string, exitCode: number): { authenticated: boolean; login?: string; host?: string } {
  const loginMatch = output.match(/Logged in to\s+(\S+)\s+account\s+(\S+)/i);
  if (loginMatch && exitCode === 0) {
    return { authenticated: true, host: loginMatch[1], login: loginMatch[2] };
  }
  return { authenticated: false };
}

export function getGhStatus(): GhStatus {
  const versionRes = spawnSync('gh', ['--version'], { encoding: 'utf8' });
  if (versionRes.error || versionRes.status !== 0) {
    return {
      available: false,
      authenticated: false,
      detail: 'GitHub CLI (`gh`) not found on PATH. Install it for native GitHub access, or use a token in Settings / My GitHub.',
    };
  }
  const version = (versionRes.stdout ?? '').split('\n')[0]?.trim();
  const authRes = spawnSync('gh', ['auth', 'status'], { encoding: 'utf8' });
  const combined = `${authRes.stdout ?? ''}\n${authRes.stderr ?? ''}`;
  const parsed = parseGhAuthStatus(combined, authRes.status ?? 1);
  return {
    available: true,
    version,
    authenticated: parsed.authenticated,
    login: parsed.login,
    host: parsed.host,
    detail: parsed.authenticated
      ? `gh authenticated as ${parsed.login} on ${parsed.host ?? 'github.com'}.`
      : 'gh is installed but not authenticated. Run `gh auth login` in your terminal.',
  };
}
