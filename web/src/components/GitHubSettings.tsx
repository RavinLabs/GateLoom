import { useEffect, useState } from 'react';
import { Check, GitBranch, KeyRound, Loader2 } from 'lucide-react';
import {
  fetchGhRepos,
  fetchGhStatus,
  listGitHubRepos,
  startGhLogin,
  validateGitHubToken,
  type GhRepoSummary,
  type GitHubRepoSummary,
  type GitHubUser,
} from '../api.ts';

/**
 * Canonical GitHub connection settings.
 * Two native paths, both real:
 * 1) GitHub CLI (`gh`) on this machine — device-flow login started here,
 *    repos listed via `gh`, scans reuse gh's token server-side only.
 * 2) Personal read token — stored only in this browser session.
 */
export function GitHubSettings() {
  const [ghStatus, setGhStatus] = useState('checking native gh…');
  const [ghAuthed, setGhAuthed] = useState(false);
  const [ghLoginName, setGhLoginName] = useState<string | null>(null);
  const [ghRepos, setGhRepos] = useState<GhRepoSummary[]>([]);
  const [loginInfo, setLoginInfo] = useState<{ url?: string; code?: string; detail: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [token, setToken] = useState(() => sessionStorage.getItem('gateloom-github-token') ?? '');
  const [tokenUser, setTokenUser] = useState<GitHubUser | null>(null);
  const [tokenRepos, setTokenRepos] = useState<GitHubRepoSummary[]>([]);

  async function refreshGh() {
    try {
      const s = await fetchGhStatus();
      setGhStatus(s.detail);
      setGhAuthed(s.authenticated);
      setGhLoginName(s.login ?? null);
      if (s.authenticated) {
        const repos = await fetchGhRepos().catch(() => []);
        setGhRepos(repos);
      }
    } catch {
      setGhStatus('gh status unavailable (server cannot run gh)');
      setGhAuthed(false);
    }
  }

  useEffect(() => {
    void refreshGh();
  }, []);

  async function beginLogin() {
    setBusy(true);
    setError(null);
    try {
      setLoginInfo(await startGhLogin());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'gh login start failed');
    } finally {
      setBusy(false);
    }
  }

  async function connectToken() {
    setBusy(true);
    setError(null);
    try {
      const user = await validateGitHubToken(token);
      setTokenUser(user);
      sessionStorage.setItem('gateloom-github-token', token.trim());
      setTokenRepos(await listGitHubRepos(token).catch(() => []));
    } catch (e) {
      setTokenUser(null);
      setError(e instanceof Error ? e.message : 'GitHub connect failed');
    } finally {
      setBusy(false);
    }
  }

  function disconnectToken() {
    setToken('');
    setTokenUser(null);
    setTokenRepos([]);
    sessionStorage.removeItem('gateloom-github-token');
  }

  return (
    <section className="card">
      <h2><GitBranch size={18} /> GitHub Connection</h2>

      <p className="muted">
        <strong>Native GitHub CLI (on this machine):</strong> {ghStatus}
      </p>
      <div className="downloads" style={{ marginTop: 8, marginBottom: 10 }}>
        {ghAuthed ? (
          <button className="btn btn-primary" disabled>
            <Check size={14} /> Connected via gh{ghLoginName ? ` as @${ghLoginName}` : ''}
          </button>
        ) : (
          <button className="btn" onClick={() => void beginLogin()} disabled={busy}>
            {busy ? <Loader2 size={14} /> : null} Login with GitHub CLI (gh)
          </button>
        )}
        <button className="btn btn-ghost" onClick={() => void refreshGh()} disabled={busy}>
          Check status / load my repos
        </button>
      </div>
      {loginInfo && (
        <div className="notice-ok">
          {loginInfo.detail}
          {loginInfo.url && (
            <> Open <a href={loginInfo.url} target="_blank" rel="noreferrer">{loginInfo.url}</a>
            {loginInfo.code && <> and enter code <code>{loginInfo.code}</code></>}
            </>
          )}
        </div>
      )}
      {ghRepos.length > 0 && (
        <p className="muted" style={{ marginTop: 8 }}>
          Your repos via gh: {ghRepos.slice(0, 8).map((r) => r.fullName).join(', ')}{ghRepos.length > 8 ? ` +${ghRepos.length - 8} more` : ''}.
          Pick one in the Composer workspace sidebar to scan.
        </p>
      )}

      <p className="muted" style={{ marginTop: 16, marginBottom: 8 }}>
        — or connect with a personal token (works on hosted servers too) —
      </p>
      <form
        className="repo-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (token.trim()) void connectToken();
        }}
      >
        <KeyRound size={16} className="muted" />
        <input
          type="password"
          placeholder="GitHub token (read-only is enough)"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          autoComplete="off"
        />
        <button className="btn btn-primary" type="submit" disabled={busy || !token.trim()}>
          {busy ? 'Connecting…' : 'Connect GitHub'}
        </button>
      </form>
      <p className="muted" style={{ marginTop: 6 }}>
        Stored only in this browser session; sent only to GateLoom → api.github.com. No token? GitHub → Settings →
        Developer settings → Fine-grained tokens → read-only Contents + Metadata.
      </p>
      {error && <div className="error-box">{error}</div>}
      {tokenUser && (
        <p className="muted" style={{ marginTop: 8 }}>
          Connected as <strong>@{tokenUser.login}</strong> with token — {tokenRepos.length} repo(s) visible.{' '}
          <button className="btn btn-ghost" onClick={disconnectToken}>Disconnect token</button>
        </p>
      )}
    </section>
  );
}
