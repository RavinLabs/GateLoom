import { useMemo, useState } from 'react';
import { ExternalLink, FileCode2, FileText, Info, SquareTerminal, X } from 'lucide-react';
import type { ScanRun } from '../api.ts';
import {
  findingCountByFile,
  findingLinesByFile,
  githubFileUrl,
  groupFilesByDirectory,
} from '../rightSidebarUtils.ts';
import './rightSidebar.css';

type RsTab = 'files' | 'preview' | 'terminal' | 'details';

interface RightSidebarProps {
  run: ScanRun | null;
  open: boolean;
  onClose: () => void;
  previewPath: string | null;
  onSelectFile: (path: string) => void;
}

export function RightSidebar({ run, open, onClose, previewPath, onSelectFile }: RightSidebarProps) {
  const [tab, setTab] = useState<RsTab>('files');

  const groups = useMemo(() => (run ? groupFilesByDirectory(run) : []), [run]);
  const counts = useMemo(() => (run ? findingCountByFile(run) : new Map<string, number>()), [run]);
  const flaggedLines = useMemo(() => (run ? findingLinesByFile(run) : new Map<string, Set<number>>()), [run]);

  const activePath = previewPath && run?.files.some((f) => f.path === previewPath)
    ? previewPath
    : (run?.files[0]?.path ?? null);
  const activeFile = run?.files.find((f) => f.path === activePath) ?? null;
  const activeLines = activeFile?.content?.split('\n') ?? [];
  const activeFlagged = activePath ? flaggedLines.get(activePath) : undefined;
  const githubUrl = run && activePath ? githubFileUrl(run.sourceRef, activePath) : null;

  if (!open) return null;

  function openFile(path: string) {
    onSelectFile(path);
    setTab('preview');
  }

  return (
    <aside className="right-sidebar" aria-label="Right sidebar">
      <div className="right-sidebar-head" role="tablist" aria-label="Sidebar panels">
        <button className={`rs-tab ${tab === 'files' ? 'rs-tab-active' : ''}`} onClick={() => setTab('files')}>
          <FileCode2 size={14} /> Files
        </button>
        <button className={`rs-tab ${tab === 'preview' ? 'rs-tab-active' : ''}`} onClick={() => setTab('preview')}>
          <FileText size={14} /> Preview
        </button>
        <button className={`rs-tab ${tab === 'terminal' ? 'rs-tab-active' : ''}`} onClick={() => setTab('terminal')}>
          <SquareTerminal size={14} /> Terminal
        </button>
        <button className={`rs-tab ${tab === 'details' ? 'rs-tab-active' : ''}`} onClick={() => setTab('details')}>
          <Info size={14} /> Details
        </button>
        <button className="btn btn-ghost rs-close" onClick={onClose} aria-label="Close right sidebar">
          <X size={14} />
        </button>
      </div>

      <div className="rs-body">
        {!run && (
          <p className="muted">
            No scan loaded. Run a scan from the Composer or Overview — its workspace files, preview,
            terminal activity, and details appear here.
          </p>
        )}

        {run && tab === 'files' && (
          <div>
            {groups.map((g) => (
              <div key={g.dir}>
                <div className="rs-group-label">{g.dir === '.' ? 'workspace root' : g.dir}</div>
                {g.files.map((f) => (
                  <button
                    key={f.path}
                    className={`rs-file-row ${f.path === activePath ? 'rs-file-active' : ''}`}
                    onClick={() => openFile(f.path)}
                  >
                    <span>{f.path.split('/').pop()}</span>
                    {(counts.get(f.path) ?? 0) > 0 && (
                      <span className="badge badge-red rs-file-count">{counts.get(f.path)}</span>
                    )}
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}

        {run && tab === 'preview' && (
          <div>
            <div className="section-head">
              <code style={{ fontSize: 12 }}>{activePath ?? '—'}</code>
              {githubUrl && (
                <a className="btn btn-ghost" href={githubUrl} target="_blank" rel="noreferrer">
                  <ExternalLink size={13} /> GitHub
                </a>
              )}
            </div>
            {activeFile ? (
              <div className="rs-preview" role="region" aria-label={`Preview of ${activePath}`}>
                {activeLines.map((line, i) => {
                  const lineNo = i + 1;
                  const flagged = activeFlagged?.has(lineNo);
                  return (
                    <div key={i} className={`rs-preview-line ${flagged ? 'rs-line-flagged' : ''}`}>
                      <span className="rs-preview-lineno">{lineNo}</span>
                      <span className="rs-preview-text">{line || ' '}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="muted">Select a file in the Files tab.</p>
            )}
            {activeFlagged && activeFlagged.size > 0 && (
              <p className="muted" style={{ marginTop: 8 }}>
                Highlighted lines have findings ({[...activeFlagged].join(', ')}).
              </p>
            )}
          </div>
        )}

        {run && tab === 'terminal' && (
          <div>
            <div className="rs-terminal" role="log" aria-label="Scan activity terminal">
              <div><span className="tl-stage">$</span> gateloom scan {run.sourceRef}</div>
              {run.auditTrail.map((ev) => (
                <div key={ev.seq}>
                  <span className="tl-stage">#{ev.seq} {ev.stage}</span> {ev.message}
                </div>
              ))}
              <div><span className="tl-stage">$</span> exit: scan completed, audit chain {run.auditChainValid ? 'VALID' : 'BROKEN'}</div>
            </div>
            <p className="muted" style={{ marginTop: 8 }}>
              Activity log of the current scan. For a live shell on your machine use the CLI:{' '}
              <code>cd server && npm run gate -- scan &lt;path|url&gt;</code>
            </p>
          </div>
        )}

        {run && tab === 'details' && (
          <div className="rs-details">
            <p><strong>Source</strong><br /><code>{run.sourceRef}</code></p>
            <p><strong>Scan id</strong><br /><code>{run.id}</code></p>
            <p><strong>Mode</strong><br />{run.llmMode} · {run.summary.totalFiles} file(s) · {run.summary.totalFindings} finding(s)</p>
            <p><strong>Agents</strong><br />{run.agents.length} executed (see Overview swarm panel)</p>
            {githubUrl && (
              <p>
                <a className="btn btn-ghost" href={githubUrl} target="_blank" rel="noreferrer">
                  <ExternalLink size={13} /> Open {activePath} on GitHub
                </a>
              </p>
            )}
            <p className="kicker" style={{ marginTop: 12 }}>Summary JSON</p>
            <pre className="rs-json">{JSON.stringify(run.summary, null, 2)}</pre>
          </div>
        )}
      </div>
    </aside>
  );
}
