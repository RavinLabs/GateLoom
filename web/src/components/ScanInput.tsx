import { useState } from 'react';
import { FolderOpen, GitBranch, KeyRound, FileCode2, Play } from 'lucide-react';
import {
  listGitHubRepos,
  validateGitHubToken,
  type DemoSummary,
  type GitHubRepoSummary,
  type GitHubUser,
} from '../api.ts';

type WorkspaceMode = 'demo' | 'github' | 'mine' | 'local';

interface ScanInputProps {
  demos: DemoSummary[];
  loading: boolean;
  error: string | null;
  onDemo: (demoId: string) => void;
  onRepo: (repoUrl: string, token?: string) => void;
  onPaste: (files: Array<{ path: string; content: string }>) => void;
  onLocalPath: (path: string) => void;
}

export function ScanInput({ demos, loading, error, onDemo, onRepo, onPaste, onLocalPath }: ScanInputProps) {
  const [mode, setMode] = useState<WorkspaceMode>('demo');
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

  const tabs: Array<{ mode: WorkspaceMode; label: string }> = [
    { mode: 'demo', label: 'Demo & Paste' },
    { mode: 'github', label: 'GitHub URL' },
    { mode: 'mine', label: 'My GitHub' },
    { mode: 'local', label: 'Local Path' },
  ];

  return (
    <section className="card input-card">
      <div className="demo-row" role="tablist" aria-label="Workspace">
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

      {mode === 'demo' && (
        <>
          <div className="demo-row">
            <span className="label">1-Click Demos:</span>
            {demos.map((d) => (
              <button key={d.id} className="btn btn-demo" disabled={loading} onClick={() => onDemo(d.id)} title={d.tagline}>
                <Play size={14} /> {d.name}
              </button>
            ))}
            <button className="btn btn-ghost" onClick={() => setShowPaste((v) => !v)}>
              <FileCode2 size={14} /> {showPaste ? 'Hide Paste' : 'Paste Files'}
            </button>
          </div>
          {showPaste && (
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
        </>
      )}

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
              placeholder="GitHub token (read-only fine-grained token is enough) — stored only in this browser session, sent only to GateLoom → api.github.com"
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
            Env-token servers work too (no login needed).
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
            Runs on the machine hosting this server. For a hosted demo server, use GitHub URL / My GitHub / Paste —
            or use the CLI/MCP server locally, which scan your disk directly.
          </p>
        </div>
      )}

      {error && <div className="error-box">{error}</div>}
    </section>
  );
}
