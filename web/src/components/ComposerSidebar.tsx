import { useEffect, useState } from 'react';
import { FolderOpen, GitBranch, TerminalSquare } from 'lucide-react';
import { fetchGhStatus, listGitHubRepos, type GitHubRepoSummary, type ScanListItem, type ScanRun } from '../api.ts';
import { CustomSelect } from './CustomSelect.tsx';
import './composerSidebar.css';
export type ComposerWorkspaceKind = 'none' | 'github' | 'mine' | 'local';
interface ComposerSidebarProps {
  run: ScanRun | null;
  history: ScanListItem[];
  wsKind: ComposerWorkspaceKind;
  onWsKindChange: (kind: ComposerWorkspaceKind) => void;
  wsValue: string;
  onWsValueChange: (value: string) => void;
  log: string[];
  onOpenScan: (id: string) => void;
}
export function ComposerSidebar({ run, history, wsKind, onWsKindChange, wsValue, onWsValueChange, log, onOpenScan }: ComposerSidebarProps) {
  const [ghRepos, setGhRepos] = useState<GitHubRepoSummary[]>([]);
  const [ghInfo, setGhInfo] = useState<string>('checking gh…');
  useEffect(() => {
    fetchGhStatus()
      .then((s) => setGhInfo(s.available ? s.detail : 'gh CLI not found — token connect still available in My GitHub tab'))
      .catch(() => setGhInfo('gh status unavailable'));
    const token = sessionStorage.getItem('gateloom-github-token') ?? '';
    if (token) listGitHubRepos(token).then(setGhRepos).catch(() => setGhRepos([]));
  }, []);
  const files = run?.files ?? [];
  return (
      <div className="composer-side">
        <section className="card">
          <h2>{wsKind === 'local' ? <FolderOpen size={16} /> : <GitBranch size={16} />} Workspace</h2>
          <div className="small-label">
            <span style={{ display: 'block', marginBottom: 4 }}>Source</span>
            <CustomSelect
              value={wsKind}
              ariaLabel="Workspace source"
              onChange={(v) => onWsKindChange(v as ComposerWorkspaceKind)}
              options={[
                { value: 'none', label: 'None (type target inline)' },
                { value: 'github', label: 'GitHub repository URL' },
                { value: 'mine', label: 'My GitHub (connected repos)' },
                { value: 'local', label: 'Local workspace path' },
              ]}
            />
          </div>
          {wsKind === 'github' && (
            <label className="small-label">
              Repository URL
              <input type="url" value={wsValue} onChange={(e) => onWsValueChange(e.target.value)} placeholder="https://github.com/owner/repo" />
            </label>
          )}
          {wsKind === 'mine' && (
            <div className="small-label">
              <span style={{ display: 'block', marginBottom: 4 }}>
                Repository{ghRepos.length === 0 ? ' (connect GitHub in My GitHub tab first)' : ''}
              </span>
              <CustomSelect
                value={wsValue}
                ariaLabel="Connected repository"
                placeholder="Select a repo…"
                onChange={onWsValueChange}
                options={[
                  { value: '', label: 'Select a repo…' },
                  ...ghRepos.map((r) => ({
                    value: r.fullName,
                    label: `${r.fullName}${r.private ? ' (private)' : ''}`,
                  })),
                ]}
              />
            </div>
          )}
          {wsKind === 'local' && (
            <label className="small-label">
              Local path
              <input type="text" value={wsValue} onChange={(e) => onWsValueChange(e.target.value)} placeholder="C:\\Users\\you\\project or /home/you/project" />
            </label>
          )}
          <p className="muted">Native GitHub CLI: {ghInfo}</p>
          <p className="muted">Selected workspace is applied automatically when you say “scan my workspace”.</p>
        </section>
        <section className="card">
          <h2>Scanned files</h2>
          {files.length === 0 ? (
            <p className="muted">No scan loaded yet.</p>
          ) : (
            <div className="workspace-files">
              {files.map((f) => (
                <div key={f.path}>
                  <code>{f.path}</code>{' '}
                  <span className="muted">· {run ? run.findings.filter((x) => x.filePath === f.path).length : 0} finding(s)</span>
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="card">
          <h2>Recent scans</h2>
          {history.length === 0 ? (
            <p className="muted">No stored scans.</p>
          ) : (
            <div className="history-list">
              {history.slice(0, 6).map((s) => (
                <button key={s.id} className="history-item" onClick={() => onOpenScan(s.id)}>
                  <span className="history-main">
                    <code>{s.sourceRef}</code>
                    <span className="muted">{s.summary.totalFindings} finding(s) · {s.summary.fixedVerified} fixed{s.sessionId ? ` · session ${s.sessionId.slice(0, 8)}` : ''}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
        <section className="card">
          <h2><TerminalSquare size={16} /> Activity</h2>
          <div className="terminal-log" aria-label="Terminal output">
            {log.map((line, i) => {
              const match = line.match(/^\u0001(cmd|ok|err)\u0001(.*)$/);
              return (
                <div key={i} className={match ? `tl-${match[1]}` : undefined}>
                  {match ? match[2] : line}
                </div>
              );
            })}
          </div>
        </section>
      </div>
  );
}
