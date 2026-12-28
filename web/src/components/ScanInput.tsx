import { useEffect, useState } from 'react';
import { Check, FolderOpen, GitBranch, KeyRound } from 'lucide-react';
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

type WorkspaceMode = 'github' | 'mine' | 'local' | 'paste';

interface ScanInputProps {
  defaultMode?: WorkspaceMode;
  loading: boolean;
  error: string | null;
  onRepo: (repoUrl: string, token?: string, useGhCli?: boolean) => void;
  onPaste: (files: Array<{ path: string; content: string }>) => void;
  onLocalPath: (path: string) => void;
}

export function ScanInput({ defaultMode, loading, error, onRepo, onPaste, onLocalPath }: ScanInputProps) {
  const [mode, setMode] = useState<WorkspaceMode>(defaultMode ?? 'github');
  const [repoUrl, setRepoUrl] = useState('');
  const [showPaste, setShowPaste] = useState(false);
  const [wfText, setWfText] = useState('');
  const [dfText, setDfText] = useState('');

  // My GitHub workspace state (token lives only in this tab's memory + sessionStorage)
  const [token, setToken] = useState(() => sessionStorage.getItem('gateloom-github-token') ?? '');
  const [ghUser, setGhUser] = useState<GitHubUser | null>(null);
  const [repos, setRepos] = useState<GitHubRepoSummary[]>([]);
  const [selectedRepo, setSelectedRepo] = useState('');
  const [ghBusy, setGhBusy] = useState(false);
  const [ghError, setGhError] = useState<string | null>(null);
  const [ghCliStatus, setGhCliStatus] = useState<string>('checking native gh…');
  const [ghAuthenticated, setGhAuthenticated] = useState(false);
  const [ghLoginName, setGhLoginName] = useState<string | null>(null);
  const [ghLoginInfo, setGhLoginInfo] = useState<{ url?: string; code?: string; detail: string } | null>(null);
  const [ghNativeRepos, setGhNativeRepos] = useState<GhRepoSummary[]>([]);
  const [ghSelectedRepo, setGhSelectedRepo] = useState('');

  const [localPath, setLocalPath] = useState('');

  async function connectGitHub() {
    setGhBusy(true);
    setGhError(null);
    try {
      const user = await validateGitHubToken(token);
      setGhUser(user);
      sessionStorage.setItem('gateloom-github-token', token.trim());
      const list = await listGitHubRepos(token);
      setRepos(list);
      setSelectedRepo(list[0]?.fullName ?? '');
    } catch (e) {
      setGhUser(null);
      setRepos([]);
      setGhError(e instanceof Error ? e.message : 'GitHub connect failed');
    } finally {
      setGhBusy(false);
    }
  }

  function disconnectGitHub() {
    setToken('');
    setGhUser(null);
    setRepos([]);
    sessionStorage.removeItem('gateloom-github-token');
  }

  async function refreshGhStatus() {
    try {
      const s = await fetchGhStatus();
      setGhCliStatus(s.detail);
      setGhAuthenticated(s.authenticated);
      setGhLoginName(s.login ?? null);
      if (s.authenticated) {
        const list = await fetchGhRepos().catch(() => []);
        setGhNativeRepos(list);
        setGhSelectedRepo((prev) => prev || list[0]?.fullName || '');
      }
    } catch {
      setGhCliStatus('gh status unavailable (server cannot run gh)');
    }
  }

  async function beginGhLogin() {
    setGhBusy(true);
    setGhError(null);
    try {
      const result = await startGhLogin();
      setGhLoginInfo(result);
    } catch (e) {
      setGhError(e instanceof Error ? e.message : 'gh login start failed');
    } finally {
      setGhBusy(false);
    }
  }

  useEffect(() => {
    if (mode === 'mine') void refreshGhStatus();
  }, [mode]);

  const tabs: Array<{ mode: WorkspaceMode; label: string }> = [
    { mode: 'github', label: 'GitHub URL' },
    { mode: 'mine', label: 'My GitHub' },
    { mode: 'local', label: 'Local Path' },
    { mode: 'paste', label: 'Paste Files' },
  ];

  return (
    <section className="card input-card">
      <div className="tabs-row" role="tablist" aria-label="Workspace">
        {tabs.map((t) => (
          <button
            key={t.mode}
            className={`btn ${mode === t.mode ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setMode(t.mode)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {mode === 'github' && (
        <form
          className="repo-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (repoUrl.trim()) onRepo(repoUrl.trim());
          }}
        >
          <GitBranch size={16} className="muted" />
          <input
            type="url"
            placeholder="https://github.com/owner/repo (public repo — static config fetch only, never executes code)"
            value={repoUrl}
            onChange={(e) => setRepoUrl(e.target.value)}
          />
          <button className="btn btn-primary" type="submit" disabled={loading || !repoUrl.trim()}>
            {loading ? 'Scanning…' : 'Scan Repo'}
          </button>
        </form>
      )}

      {mode === 'mine' && (
        <div>
          <p className="muted" style={{ marginBottom: 8 }}>
            <strong>Native GitHub CLI (on this machine):</strong> {ghCliStatus}
          </p>
          <div className="downloads" style={{ marginBottom: 10 }}>
            {ghAuthenticated ? (
              <button className="btn btn-primary" disabled aria-disabled="true">
                <Check size={14} /> Connected via gh{ghLoginName ? ` as @${ghLoginName}` : ''}
              </button>
            ) : (
              <button className="btn" onClick={() => void beginGhLogin()} disabled={ghBusy}>
                Login with GitHub CLI (gh)
              </button>
            )}
            <button className="btn btn-ghost" onClick={() => void refreshGhStatus()} disabled={ghBusy}>
              Check status / load my repos
            </button>
          </div>
          {ghLoginInfo && (
            <div className="notice-ok">
              {ghLoginInfo.detail}
              {ghLoginInfo.url && (
                <> Open <a href={ghLoginInfo.url} target="_blank" rel="noreferrer">{ghLoginInfo.url}</a>
                {ghLoginInfo.code && <> and enter code <code>{ghLoginInfo.code}</code></>}
                </>
              )}
            </div>
          )}
          {ghNativeRepos.length > 0 && (
            <form
              className="repo-form"
              style={{ marginBottom: 12 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (ghSelectedRepo) onRepo(`https://github.com/${ghSelectedRepo}`, undefined, true);
              }}
            >
              <GitBranch size={16} className="muted" />
              <select
                value={ghSelectedRepo}
                onChange={(e) => setGhSelectedRepo(e.target.value)}
                aria-label="Select repository from gh CLI"
                style={{ flex: 1, background: 'transparent', border: 'none', color: 'var(--text)', outline: 'none' }}
              >
                {ghNativeRepos.map((r) => (
                  <option key={r.fullName} value={r.fullName}>
                    {r.fullName}{r.isPrivate ? ' (private)' : ''}
                  </option>
                ))}
              </select>
              <button className="btn btn-primary" type="submit" disabled={loading || !ghSelectedRepo}>
                {loading ? 'Scanning…' : 'Scan via gh'}
              </button>
            </form>
          )}
          <p className="muted" style={{ marginBottom: 8 }}>— or connect with a personal token (works on hosted servers too) —</p>
          <form
            className="repo-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (token.trim()) void connectGitHub();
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
            <button className="btn btn-primary" type="submit" disabled={ghBusy || !token.trim()}>
              {ghBusy ? 'Connecting…' : ghUser ? 'Reconnect' : 'Connect GitHub'}
            </button>
          </form>
          <p className="muted" style={{ marginTop: 8 }}>
            No token? GitHub → Settings → Developer settings → Fine-grained tokens → read-only Contents + Metadata.
            Env-token servers work too (no login needed). Stored only in this browser session; sent only to GateLoom → api.github.com.
          </p>
          {ghError && <div className="error-box">{ghError}</div>}
          {ghUser && (
            <>
              <p className="muted" style={{ marginTop: 8 }}>
                Connected as <strong>@{ghUser.login}</strong>{' '}
                <button className="btn btn-ghost" onClick={disconnectGitHub}>Disconnect</button>
              </p>
              <form
                className="repo-form"
                style={{ marginTop: 8 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (selectedRepo) onRepo(`https://github.com/${selectedRepo}`, token.trim());
                }}
              >
                <GitBranch size={16} className="muted" />
                <select
                  value={selectedRepo}
                  onChange={(e) => setSelectedRepo(e.target.value)}
                  aria-label="Select repository"
                  style={{ flex: 1, background: 'transparent', border: 'none', color: 'var(--text)', outline: 'none' }}
                >
                  {repos.length === 0 && <option value="">No repositories returned</option>}
                  {repos.map((r) => (
                    <option key={r.fullName} value={r.fullName}>
                      {r.fullName}{r.private ? ' (private)' : ''}
                    </option>
                  ))}
                </select>
                <button className="btn btn-primary" type="submit" disabled={loading || !selectedRepo}>
                  {loading ? 'Scanning…' : 'Scan Selected Repo'}
                </button>
              </form>
            </>
          )}
        </div>
      )}

      {mode === 'local' && (
        <div>
          <form
            className="repo-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (localPath.trim()) onLocalPath(localPath.trim());
            }}
          >
            <FolderOpen size={16} className="muted" />
            <input
              type="text"
              placeholder="/absolute/path/to/your/repo (server must run on this machine with GATELOOM_ALLOW_LOCAL_PATHS=1)"
              value={localPath}
              onChange={(e) => setLocalPath(e.target.value)}
            />
            <button className="btn btn-primary" type="submit" disabled={loading || !localPath.trim()}>
              {loading ? 'Scanning…' : 'Scan Local Workspace'}
            </button>
          </form>
          <p className="muted" style={{ marginTop: 8 }}>
            Runs on the machine hosting this server. For a hosted server, use GitHub URL / My GitHub / Paste —
            or use the CLI/MCP server locally, which scan your disk directly.
          </p>
        </div>
      )}

      {mode === 'paste' && (
        <div className="paste-grid">
          <div>
            <label className="small-label">.github/workflows/ci.yml</label>
            <textarea rows={7} placeholder="Paste GitHub Actions workflow YAML..." value={wfText} onChange={(e) => setWfText(e.target.value)} />
          </div>
          <div>
            <label className="small-label">Dockerfile</label>
            <textarea rows={7} placeholder="Paste Dockerfile..." value={dfText} onChange={(e) => setDfText(e.target.value)} />
          </div>
          <div className="paste-actions">
            <button
              className="btn btn-primary"
              disabled={loading || (!wfText.trim() && !dfText.trim())}
              onClick={() => {
                const files: Array<{ path: string; content: string }> = [];
                if (wfText.trim()) files.push({ path: '.github/workflows/ci.yml', content: wfText });
                if (dfText.trim()) files.push({ path: 'Dockerfile', content: dfText });
                onPaste(files);
              }}
            >
              Analyze Pasted Files
            </button>
          </div>
        </div>
      )}

      {error && <div className="error-box">{error}</div>}
    </section>
  );
}
