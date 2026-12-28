import {
  Check,
  ExternalLink,
  GitBranch,
  GitPullRequest,
  KeyRound,
  Loader2,
  Play,
  RefreshCw,
  RotateCw,
  Workflow,
} from 'lucide-react';
import { useGitHubConnection } from '../useGitHubConnection.ts';
import './githubSettings.css';
function runBadgeClass(conclusion: string | null, status: string): string {
  const val = (conclusion ?? status).toLowerCase();
  if (val === 'success') return 'ghs-b-green';
  if (val === 'failure' || val === 'cancelled' || val === 'timed_out') return 'ghs-b-red';
  if (val === 'in_progress' || val === 'queued') return 'ghs-b-amber';
  return 'ghs-b-dim';
}
export function GitHubSettings() {
  const {
    ghStatus, ghAuthed, ghLoginName, loginInfo, busy, opBusy, notice, error,
    token, setToken, tokenUser,
    selectedRepo, setSelectedRepo, tab, setTab, prs, runs, workflows, loadingHub,
    allRepos, refreshGh, loadRepoData, beginLogin, connectToken, disconnectToken,
    handleRerun, handleDispatch, connectedLabel,
  } = useGitHubConnection();
  return (
    <section className="card ghs-card">
      <div className="ghs-head">
        <div className="ghs-title">
          <GitBranch size={18} style={{ color: 'var(--accent)' }} />
          <div>
            <h2>GitHub Connection &amp; Control</h2>
            <div className="ghs-sub">{ghStatus}</div>
          </div>
        </div>
        <div className="ghs-actions">
          <span className={`ghs-status-pill ${ghAuthed || tokenUser ? 'ghs-status-ok' : ''}`}>
            {(ghAuthed || tokenUser) && <Check size={12} />} {connectedLabel}
          </span>
          {!ghAuthed && (
            <button className="btn btn-primary" onClick={() => void beginLogin()} disabled={busy}>
              {busy ? <Loader2 size={13} /> : null} Login with gh
            </button>
          )}
          <button
            className="btn btn-ghost"
            onClick={() => {
              void refreshGh();
              if (selectedRepo) void loadRepoData(selectedRepo);
            }}
            title="Refresh GitHub status, PRs, and Actions"
          >
            <RefreshCw size={13} /> Refresh
          </button>
        </div>
      </div>
      {loginInfo && (
        <div className="ghs-notice">
          {loginInfo.detail}{' '}
          {loginInfo.url && (
            <>
              Open <a href={loginInfo.url} target="_blank" rel="noreferrer">{loginInfo.url}</a>
              {loginInfo.code && <> · code <code>{loginInfo.code}</code></>}
            </>
          )}
        </div>
      )}
      {allRepos.length > 0 && (
        <div className="ghs-repo-grid" role="tablist" aria-label="Connected repositories">
          {allRepos.slice(0, 12).map((name) => (
            <button
              key={name}
              type="button"
              className={`ghs-repo-pill ${selectedRepo === name ? 'ghs-repo-active' : ''}`}
              onClick={() => setSelectedRepo(name)}
            >
              <GitBranch size={11} /> {name.split('/')[1] ?? name}
            </button>
          ))}
        </div>
      )}
      <div className="ghs-tabs" role="tablist" aria-label="GitHub hub sections">
        <button className={`ghs-tab ${tab === 'prs' ? 'ghs-tab-active' : ''}`} onClick={() => setTab('prs')}>
          <GitPullRequest size={13} /> Pull Requests ({prs.length})
        </button>
        <button className={`ghs-tab ${tab === 'runs' ? 'ghs-tab-active' : ''}`} onClick={() => setTab('runs')}>
          <Play size={13} /> Action Runs ({runs.length})
        </button>
        <button className={`ghs-tab ${tab === 'workflows' ? 'ghs-tab-active' : ''}`} onClick={() => setTab('workflows')}>
          <Workflow size={13} /> Workflows ({workflows.length})
        </button>
        <button className={`ghs-tab ${tab === 'token' ? 'ghs-tab-active' : ''}`} onClick={() => setTab('token')}>
          <KeyRound size={13} /> Token Auth
        </button>
      </div>
      {notice && <div className="ghs-notice">{notice}</div>}
      {error && <div className="error-box">{error}</div>}
      {tab === 'prs' && (
        <div className="ghs-list">
          {loadingHub ? (
            <p className="ghs-empty">Loading pull requests…</p>
          ) : prs.length === 0 ? (
            <p className="ghs-empty">No open pull requests in <code>{selectedRepo || 'repo'}</code>. In Composer you can also ask: <code>list prs in owner/repo</code>.</p>
          ) : (
            prs.map((pr) => (
              <div key={pr.number} className="ghs-row">
                <div className="ghs-row-main">
                  <span className="ghs-row-title">#{pr.number} {pr.title}</span>
                  <span className="ghs-row-meta">{pr.headRef} → {pr.baseRef} · @{pr.user}</span>
                </div>
                <div className="ghs-row-actions">
                  <span className={`ghs-badge ${pr.draft ? 'ghs-b-dim' : 'ghs-b-green'}`}>{pr.draft ? 'draft' : pr.state}</span>
                  <a className="btn btn-ghost" href={pr.htmlUrl} target="_blank" rel="noreferrer" aria-label="Open PR on GitHub">
                    <ExternalLink size={13} />
                  </a>
                </div>
              </div>
            ))
          )}
        </div>
      )}
      {tab === 'runs' && (
        <div className="ghs-list">
          {loadingHub ? (
            <p className="ghs-empty">Loading workflow runs…</p>
          ) : runs.length === 0 ? (
            <p className="ghs-empty">No GitHub Actions runs found in <code>{selectedRepo || 'repo'}</code>.</p>
          ) : (
            runs.map((r) => (
              <div key={r.id} className="ghs-row">
                <div className="ghs-row-main">
                  <span className="ghs-row-title">{r.name}</span>
                  <span className="ghs-row-meta">#{r.id} · {r.headBranch} · {r.event}</span>
                </div>
                <div className="ghs-row-actions">
                  <span className={`ghs-badge ${runBadgeClass(r.conclusion, r.status)}`}>{r.conclusion ?? r.status}</span>
                  <button
                    className="btn btn-ghost"
                    disabled={opBusy === `rerun:${r.id}`}
                    onClick={() => void handleRerun(r.id)}
                    title="Re-run this workflow"
                  >
                    {opBusy === `rerun:${r.id}` ? <Loader2 size={12} /> : <RotateCw size={12} />} Re-run
                  </button>
                  <a className="btn btn-ghost" href={r.htmlUrl} target="_blank" rel="noreferrer" aria-label="Open run on GitHub">
                    <ExternalLink size={13} />
                  </a>
                </div>
              </div>
            ))
          )}
        </div>
      )}
      {tab === 'workflows' && (
        <div className="ghs-list">
          {loadingHub ? (
            <p className="ghs-empty">Loading workflows…</p>
          ) : workflows.length === 0 ? (
            <p className="ghs-empty">No workflows configured in <code>{selectedRepo || 'repo'}</code>.</p>
          ) : (
            workflows.map((wf) => (
              <div key={wf.id} className="ghs-row">
                <div className="ghs-row-main">
                  <span className="ghs-row-title">{wf.name}</span>
                  <span className="ghs-row-meta">{wf.path} · {wf.state}</span>
                </div>
                <div className="ghs-row-actions">
                  <button
                    className="btn"
                    disabled={opBusy === `wf:${wf.id}`}
                    onClick={() => void handleDispatch(wf)}
                    title="Trigger workflow_dispatch on main"
                  >
                    {opBusy === `wf:${wf.id}` ? <Loader2 size={12} /> : <Play size={12} />} Run
                  </button>
                  <a className="btn btn-ghost" href={wf.htmlUrl} target="_blank" rel="noreferrer" aria-label="View workflow on GitHub">
                    <ExternalLink size={13} />
                  </a>
                </div>
              </div>
            ))
          )}
        </div>
      )}
      {tab === 'token' && (
        <div>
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
              placeholder="GitHub personal access token (Contents/PR/Actions)"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              autoComplete="off"
            />
            <button className="btn btn-primary" type="submit" disabled={busy || !token.trim()}>
              {busy ? 'Connecting…' : 'Connect'}
            </button>
          </form>
          <p className="muted" style={{ marginTop: 8 }}>
            Stored only in this browser session and forwarded to <code>api.github.com</code>. Fine-grained scopes: <code>Contents</code> + <code>Pull requests</code> (read) + optional <code>Actions</code> (read/write for re-run &amp; dispatch).
          </p>
          {tokenUser && (
            <button className="btn btn-ghost" style={{ marginTop: 6 }} onClick={disconnectToken}>
              Disconnect token (@{tokenUser.login})
            </button>
          )}
        </div>
      )}
    </section>
  );
}
