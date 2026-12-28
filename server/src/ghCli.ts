import { spawn, spawnSync } from 'node:child_process';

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
      : 'gh is installed but not authenticated. Use “Login with GitHub CLI” here or run `gh auth login`.',
  };
}

export interface GhRepo {
  fullName: string;
  url: string;
  isPrivate: boolean;
  description: string | null;
  updatedAt: string;
}

/** Pure parser for `gh repo list --json ...` output. */
export function parseGhRepoList(stdout: string): GhRepo[] {
  try {
    const data = JSON.parse(stdout) as Array<Record<string, unknown>>;
    if (!Array.isArray(data)) return [];
    return data
      .filter((r) => typeof r.nameWithOwner === 'string')
      .map((r) => ({
        fullName: r.nameWithOwner as string,
        url: typeof r.url === 'string' ? (r.url as string) : `https://github.com/${r.nameWithOwner as string}`,
        isPrivate: r.isPrivate === true,
        description: typeof r.description === 'string' ? (r.description as string) : null,
        updatedAt: typeof r.updatedAt === 'string' ? (r.updatedAt as string) : '',
      }));
  } catch {
    return [];
  }
}

/** Lists the authenticated user's repos through the native `gh` CLI (no token handling in the browser). */
export function listGhRepos(limit = 30): { repos: GhRepo[]; error?: string } {
  const res = spawnSync(
    'gh',
    ['repo', 'list', '--limit', String(limit), '--json', 'nameWithOwner,url,isPrivate,description,updatedAt'],
    { encoding: 'utf8' }
  );
  if (res.error || res.status !== 0) {
    return { repos: [], error: 'gh repo list failed — is `gh` installed and authenticated (`gh auth login`)?' };
  }
  return { repos: parseGhRepoList(res.stdout ?? '') };
}

/**
 * Returns gh's own OAuth token for server-side GitHub API calls.
 * The token never leaves this process (it is never sent to the browser).
 */
export function getGhToken(): string | null {
  const res = spawnSync('gh', ['auth', 'token'], { encoding: 'utf8' });
  if (res.error || res.status !== 0) return null;
  const token = (res.stdout ?? '').trim();
  return token.length > 0 ? token : null;
}

export interface GhLoginStartResult {
  started: boolean;
  url?: string;
  code?: string;
  detail: string;
}

let loginProcess: ReturnType<typeof spawn> | null = null;

/**
 * Starts the native `gh auth login --web` device flow and captures the
 * verification URL/code from its output. The user completes login in their
 * browser; the UI then polls gh status. One login process at a time.
 */
export async function startGhLogin(): Promise<GhLoginStartResult> {
  if (loginProcess) {
    return { started: false, detail: 'A GitHub login is already in progress — complete it in your browser, then check status.' };
  }
  const status = getGhStatus();
  if (!status.available) return { started: false, detail: status.detail };
  if (status.authenticated) return { started: false, detail: `Already authenticated as ${status.login}.` };

  return await new Promise<GhLoginStartResult>((resolve) => {
    const child = spawn('gh', ['auth', 'login', '--hostname', 'github.com', '--git-protocol', 'https', '--web'], {
      encoding: 'utf8',
    } as never);
    loginProcess = child;
    let buffer = '';
    let settled = false;
    const finish = (value: GhLoginStartResult) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const timer = setTimeout(() => {
      finish({ started: true, detail: 'Login process started but no device code was captured yet — check your terminal running GateLoom for the URL, or run `gh auth login` manually.' });
    }, 12_000);
    const onData = (chunk: Buffer) => {
      buffer += chunk.toString();
      const url = buffer.match(/https:\/\/github\.com\/login\/device\S*/)?.[0];
      const code = buffer.match(/\b[A-Z0-9]{4}-[A-Z0-9]{4}\b/)?.[0];
      if (url || code) {
        clearTimeout(timer);
        finish({
          started: true,
          url,
          code,
          detail: 'Open the URL in your browser and enter the code to finish GitHub login, then click “Check status”.',
        });
      }
    };
    child.stdout?.on('data', onData);
    child.stderr?.on('data', onData);
    child.on('error', (err) => {
      clearTimeout(timer);
      loginProcess = null;
      finish({ started: false, detail: `Could not start gh login: ${err.message}` });
    });
    child.on('close', () => {
      loginProcess = null;
      clearTimeout(timer);
    });
  });
}
