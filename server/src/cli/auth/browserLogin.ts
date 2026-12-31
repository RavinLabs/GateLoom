import { spawn } from 'node:child_process';
import http from 'node:http';
import { saveCliAuth } from './auth.js';

export interface BrowserLoginResult {
  serverUrl: string;
  loginUrl: string;
  savedPath: string;
  user: { login?: string; email?: string; role?: string };
}

/**
 * Strictly validate a CLI loopback OAuth callback URL to prevent open-redirect attacks.
 * Only `http://127.0.0.1:<port>/callback` is allowed.
 */
export function isValidCliCallbackUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:') return false;
    if (parsed.hostname !== '127.0.0.1') return false;
    const port = Number(parsed.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return false;
    if (parsed.pathname !== '/callback') return false;
    return true;
  } catch {
    return false;
  }
}

/** Best-effort default browser opener across Linux, macOS, and Windows (no shell injection). */
export function openSystemBrowser(url: string): boolean {
  try {
    if (process.platform === 'darwin') {
      const child = spawn('open', [url], { detached: true, stdio: 'ignore' });
      child.unref();
      return true;
    }
    if (process.platform === 'win32') {
      const child = spawn('rundll32', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore' });
      child.unref();
      return true;
    }
    const child = spawn('xdg-open', [url], { detached: true, stdio: 'ignore' });
    child.unref();
    return true;
  } catch {
    return false;
  }
}

const SUCCESS_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>GateLoom CLI Signed In</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #070b14; color: #e2e8f0; display: grid; place-items: center; min-height: 100vh; }
    .card { max-width: 420px; padding: 32px; border-radius: 16px; border: 1px solid rgba(52,211,153,0.35); background: #0f172a; text-align: center; box-shadow: 0 20px 60px rgba(0,0,0,0.5); }
    h1 { font-size: 20px; margin: 0 0 8px; color: #34d399; }
    p { font-size: 14px; color: #94a3b8; line-height: 1.6; margin: 0; }
  </style>
</head>
<body>
  <div class="card">
    <h1>✓ Signed in to GateLoom</h1>
    <p>Your CLI &amp; TUI are now linked to your account. You can close this browser tab and return to your terminal.</p>
  </div>
</body>
</html>`;

/**
 * Performs a `gh auth login`-style browser OAuth login against a GateLoom server:
 * 1. Binds a one-shot HTTP server strictly on `127.0.0.1:0/callback`.
 * 2. Opens the browser to `<serverUrl>/api/auth/github/start?client=cli&cli_callback=...`.
 * 3. Receives a one-time handoff code (never a raw session token in URL).
 * 4. Exchanges the code via `POST /api/auth/exchange` and stores the token in `0600 ~/.gateloom/cli-auth.json`.
 */
export async function performBrowserLogin(
  serverUrl: string,
  options: { timeoutMs?: number; openBrowser?: boolean; onUrl?: (url: string) => void } = {},
): Promise<BrowserLoginResult> {
  const baseUrl = serverUrl.replace(/\/$/, '');
  const timeoutMs = options.timeoutMs ?? 120_000;
  const shouldOpen = options.openBrowser !== false;

  let codeResolve!: (code: string) => void;
  let codeReject!: (err: Error) => void;
  const codePromise = new Promise<string>((resolve, reject) => {
    codeResolve = resolve;
    codeReject = reject;
  });

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (reqUrl.pathname !== '/callback') {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }
    const code = (reqUrl.searchParams.get('code') ?? '').trim();
    if (!code) {
      res.writeHead(400, { 'Content-Type': 'text/plain' });
      res.end('Missing handoff code.');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(SUCCESS_HTML);
    codeResolve(code);
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    server.close();
    throw new Error('Could not bind local OAuth callback listener on 127.0.0.1.');
  }

  const callbackUrl = `http://127.0.0.1:${addr.port}/callback`;
  const loginUrl = `${baseUrl}/api/auth/github/start?client=cli&cli_callback=${encodeURIComponent(callbackUrl)}`;

  const timer = setTimeout(() => {
    codeReject(new Error('Browser login timed out. Try again or use `gateloom login --token <session-token>`.'));
  }, timeoutMs);

  try {
    options.onUrl?.(loginUrl);
    if (shouldOpen) openSystemBrowser(loginUrl);
    const handoffCode = await codePromise;

    const exchangeRes = await fetch(`${baseUrl}/api/auth/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: handoffCode }),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await exchangeRes.json().catch(() => ({}))) as {
      ok?: boolean;
      token?: string;
      user?: { login?: string; email?: string; role?: string };
      error?: string;
    };
    if (!exchangeRes.ok || !data.token) {
      throw new Error(data.error || `Token exchange failed (HTTP ${exchangeRes.status}).`);
    }
    const savedPath = saveCliAuth(baseUrl, data.token);
    return {
      serverUrl: baseUrl,
      loginUrl,
      savedPath,
      user: data.user ?? {},
    };
  } finally {
    clearTimeout(timer);
    server.close();
  }
}
