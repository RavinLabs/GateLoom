import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileCode2,
  FileDiff,
  GitBranch,
  History,
  ShieldCheck,
  WrapText,
} from 'lucide-react';
import type { ScanRun } from '../../api/api.ts';
import type { AppView } from '../layout/Sidebar.tsx';
import './panels.css';
import './diffPanel.css';

interface DiffPanelProps {
  run: ScanRun;
  onNavigate?: (view: AppView) => void;
  onPreviewFile?: (path: string) => void;
}

interface ParsedDiffLine {
  kind: 'hunk' | 'add' | 'del' | 'ctx';
  text: string;
  oldNum?: number;
  newNum?: number;
}

interface ParsedDiffFile {
  path: string;
  raw: string;
  adds: number;
  dels: number;
  lines: ParsedDiffLine[];
}

function parseCombinedDiff(diff: string): ParsedDiffFile[] {
  if (!diff.trim()) return [];
  const rawLines = diff.split('\n');
  const files: ParsedDiffFile[] = [];
  let cur: ParsedDiffFile | null = null;
  let oldNum = 0;
  let newNum = 0;

  const pushCur = () => {
    if (cur) files.push(cur);
  };

  for (const line of rawLines) {
    if (line.startsWith('diff --git ')) {
      pushCur();
      const m = line.match(/b\/(.+)$/);
      cur = { path: m?.[1] ?? line.slice(11), raw: line, adds: 0, dels: 0, lines: [] };
      continue;
    }
    if (line.startsWith('--- ')) {
      if (!cur) {
        cur = { path: line.slice(4).replace(/^a\//, ''), raw: line, adds: 0, dels: 0, lines: [] };
      } else {
        cur.raw += `\n${line}`;
      }
      continue;
    }
    if (line.startsWith('+++ ')) {
      if (cur) {
        const clean = line.slice(4).replace(/^b\//, '');
        if (clean && clean !== '/dev/null') cur.path = clean;
        cur.raw += `\n${line}`;
      }
      continue;
    }
    if (!cur) {
      cur = { path: 'patch.diff', raw: line, adds: 0, dels: 0, lines: [] };
    } else {
      cur.raw += `\n${line}`;
    }
    if (line.startsWith('@@')) {
      const m = line.match(/@@\s*-(\d+)(?:,\d+)?\s*\+(\d+)/);
      oldNum = m ? Number(m[1]) : 1;
      newNum = m ? Number(m[2]) : 1;
      cur.lines.push({ kind: 'hunk', text: line });
    } else if (line.startsWith('+')) {
      cur.adds += 1;
      cur.lines.push({ kind: 'add', text: line.slice(1), newNum });
      newNum += 1;
    } else if (line.startsWith('-')) {
      cur.dels += 1;
      cur.lines.push({ kind: 'del', text: line.slice(1), oldNum });
      oldNum += 1;
    } else {
      cur.lines.push({ kind: 'ctx', text: line.startsWith(' ') ? line.slice(1) : line, oldNum, newNum });
      oldNum += 1;
      newNum += 1;
    }
  }
  pushCur();
  return files;
}

export function DiffPanel({ run, onNavigate, onPreviewFile }: DiffPanelProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [mode, setMode] = useState<'unified' | 'split'>('unified');
  const [wrap, setWrap] = useState(false);
  const [selectedFile, setSelectedFile] = useState<string>('');
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [expandedAttempt, setExpandedAttempt] = useState<string | null>(null);
  const [prBusy, setPrBusy] = useState(false);
  const [prResult, setPrResult] = useState<{ number: number; url: string; branch: string } | null>(null);
  const [prError, setPrError] = useState<string | null>(null);

  const patchedFiles = useMemo(
    () => run.files.filter((f) => typeof f.patchedContent === 'string' && f.patchedContent !== f.content),
    [run.files],
  );
  const canCreatePr = run.sourceType === 'github' && patchedFiles.length > 0;

  async function handleCreatePr() {
    setPrBusy(true);
    setPrError(null);
    setPrResult(null);
    try {
      const token = (() => {
        try {
          return sessionStorage.getItem('gateloom-session-token');
        } catch {
          return null;
        }
      })();
      const res = await fetch('/api/github-app/create-pr', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          repoUrl: run.sourceRef,
          scanId: run.id,
          files: patchedFiles.map((f) => ({ path: f.path, content: f.patchedContent! })),
        }),
      });
      const json = (await res.json()) as { number?: number; url?: string; branch?: string; error?: string };
      if (!res.ok || !json.url || !json.number) {
        throw new Error(json.error ?? `HTTP ${res.status}`);
      }
      setPrResult({ number: json.number, url: json.url, branch: json.branch ?? '' });
    } catch (err) {
      setPrError(err instanceof Error ? err.message : 'Failed to create Pull Request');
    } finally {
      setPrBusy(false);
    }
  }

  const parsedFiles = useMemo(() => parseCombinedDiff(run.combinedDiff), [run.combinedDiff]);
  const totalAdds = useMemo(() => parsedFiles.reduce((s, f) => s + f.adds, 0), [parsedFiles]);
  const totalDels = useMemo(() => parsedFiles.reduce((s, f) => s + f.dels, 0), [parsedFiles]);
  const visibleFiles = selectedFile ? parsedFiles.filter((f) => f.path === selectedFile) : parsedFiles;

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1600);
  };

  const toggleCollapse = (path: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const renderUnified = (file: ParsedDiffFile) => (
    <div className={`dp-table-wrap ${wrap ? 'dp-wrap' : ''}`}>
      <table className="dp-table" aria-label={`Unified diff for ${file.path}`}>
        <tbody>
          {file.lines.map((l, i) => {
            if (l.kind === 'hunk') {
              return (
                <tr key={i} className="dp-row-hunk">
                  <td colSpan={4}>{l.text}</td>
                </tr>
              );
            }
            const cls = l.kind === 'add' ? 'dp-row-add' : l.kind === 'del' ? 'dp-row-del' : '';
            const sign = l.kind === 'add' ? '+' : l.kind === 'del' ? '-' : ' ';
            return (
              <tr key={i} className={cls}>
                <td className="dp-lnum">{l.oldNum ?? ''}</td>
                <td className="dp-lnum">{l.newNum ?? ''}</td>
                <td className="dp-sign">{sign}</td>
                <td className="dp-code">{l.text || ' '}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  const renderSplit = (file: ParsedDiffFile) => {
    const left = file.lines.filter((l) => l.kind !== 'add');
    const right = file.lines.filter((l) => l.kind !== 'del');
    return (
      <div className={`dp-split-grid ${wrap ? 'dp-wrap' : ''}`}>
        <div className="dp-split-pane">
          <table className="dp-table" aria-label={`Before ${file.path}`}>
            <tbody>
              {left.map((l, i) => (
                <tr key={i} className={l.kind === 'hunk' ? 'dp-row-hunk' : l.kind === 'del' ? 'dp-row-del' : ''}>
                  <td className="dp-lnum">{l.kind === 'hunk' ? '' : (l.oldNum ?? '')}</td>
                  <td className="dp-code">{l.text || ' '}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="dp-split-pane">
          <table className="dp-table" aria-label={`After ${file.path}`}>
            <tbody>
              {right.map((l, i) => (
                <tr key={i} className={l.kind === 'hunk' ? 'dp-row-hunk' : l.kind === 'add' ? 'dp-row-add' : ''}>
                  <td className="dp-lnum">{l.kind === 'hunk' ? '' : (l.newNum ?? '')}</td>
                  <td className="dp-code">{l.text || ' '}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="dp-root">
      <section className="pnl-hero">
        <div className="pnl-hero-left">
          <h2 className="pnl-title">
            <FileDiff size={18} style={{ color: 'var(--accent)' }} />
            <span>Verified Patch Diff</span>
            {run.combinedDiff ? (
              <span className="pnl-status-pill pnl-status-ok">
                +{totalAdds} / -{totalDels}
              </span>
            ) : run.summary.totalFindings === 0 ? (
              <span className="pnl-status-pill pnl-status-ok">Clean scan</span>
            ) : (
              <span className="pnl-status-pill">Manual review</span>
            )}
          </h2>
          <p className="pnl-sub">
            {run.sourceRef} ·{' '}
            {run.combinedDiff
              ? `${parsedFiles.length} file(s) patched · ${run.patchAttempts.length} verification attempt(s) · re-parsed & checked for regressions`
              : `${run.summary.totalFiles} file(s) scanned · ${run.summary.totalFindings} finding(s) · ${run.summary.fixedVerified} auto-fixed · ${run.summary.manualReview} manual review`}
          </p>
        </div>
        {run.combinedDiff && (
          <div className="pnl-actions">
            <button type="button" className="btn" onClick={() => copyText('all', run.combinedDiff)}>
              {copiedKey === 'all' ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy diff</>}
            </button>
            <a className="btn" href={`/api/scans/${run.id}/diff`} download>
              <Download size={13} /> Download .diff
            </a>
            {canCreatePr && (
              <button type="button" className="btn btn-primary" disabled={prBusy} onClick={() => void handleCreatePr()}>
                <GitBranch size={13} /> {prBusy ? 'Opening PR…' : 'Create Pull Request'}
              </button>
            )}
          </div>
        )}
      </section>
      {prError && <div className="banner banner-error" role="alert">{prError}</div>}
      {prResult && (
        <div className="banner banner-ok" role="status">
          Pull Request #{prResult.number} opened on branch <code>{prResult.branch}</code> —{' '}
          <a href={prResult.url} target="_blank" rel="noreferrer" style={{ color: 'inherit', textDecoration: 'underline' }}>
            View on GitHub
          </a>
        </div>
      )}

      <div className="dp-kpis" role="region" aria-label="Patch verification summary">
        <div className="dp-kpi">
          <span className="dp-kpi-num">{parsedFiles.length}</span>
          <span className="dp-kpi-lbl">Files patched</span>
        </div>
        <div className="dp-kpi">
          <span className={`dp-kpi-num ${totalAdds > 0 ? 'green' : ''}`}>+{totalAdds}</span>
          <span className="dp-kpi-lbl">Lines added</span>
        </div>
        <div className="dp-kpi">
          <span className={`dp-kpi-num ${totalDels > 0 ? 'red' : ''}`}>-{totalDels}</span>
          <span className="dp-kpi-lbl">Lines removed</span>
        </div>
        <div className="dp-kpi">
          <span className={`dp-kpi-num ${run.summary.fixedVerified > 0 ? 'green' : ''}`}>{run.summary.fixedVerified}</span>
          <span className="dp-kpi-lbl">Verified fixes</span>
        </div>
        <div className="dp-kpi">
          <span className={`dp-kpi-num ${run.summary.manualReview > 0 ? 'amber' : ''}`}>{run.summary.manualReview}</span>
          <span className="dp-kpi-lbl">Manual review</span>
        </div>
      </div>

      {parsedFiles.length > 0 ? (
        <>
          <div className="dp-toolbar">
            <div className="dp-file-pills">
              <button
                type="button"
                className={`dp-file-pill ${selectedFile === '' ? 'active' : ''}`}
                onClick={() => setSelectedFile('')}
              >
                All files ({parsedFiles.length})
              </button>
              {parsedFiles.map((f) => (
                <button
                  key={f.path}
                  type="button"
                  className={`dp-file-pill ${selectedFile === f.path ? 'active' : ''}`}
                  onClick={() => setSelectedFile((cur) => (cur === f.path ? '' : f.path))}
                >
                  {f.path.split('/').pop()}
                </button>
              ))}
            </div>
            <div className="dp-controls">
              <div className="dp-seg" role="group" aria-label="Diff view mode">
                <button type="button" className={`dp-seg-btn ${mode === 'unified' ? 'active' : ''}`} onClick={() => setMode('unified')}>
                  Unified
                </button>
                <button type="button" className={`dp-seg-btn ${mode === 'split' ? 'active' : ''}`} onClick={() => setMode('split')}>
                  Split
                </button>
              </div>
              <button
                type="button"
                className={`btn ${wrap ? 'btn-primary' : ''}`}
                onClick={() => setWrap((v) => !v)}
                aria-label="Toggle line wrap"
                title="Toggle line wrap"
              >
                <WrapText size={13} />
              </button>
            </div>
          </div>

          {visibleFiles.map((file) => {
            const isCollapsed = collapsed.has(file.path);
            return (
              <section key={file.path} className="dp-file-card">
                <div className="dp-file-head">
                  <button type="button" className="dp-file-head-left" onClick={() => toggleCollapse(file.path)}>
                    {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                    <FileCode2 size={14} style={{ color: 'var(--accent)' }} />
                    <span>{file.path}</span>
                  </button>
                  <div className="dp-file-head-actions">
                    <span className="dp-stat-add">+{file.adds}</span>
                    <span className="dp-stat-del">-{file.dels}</span>
                    <button type="button" className="btn" onClick={() => copyText(file.path, file.raw)}>
                      {copiedKey === file.path ? <Check size={12} /> : <Copy size={12} />}
                    </button>
                    {onPreviewFile && (
                      <button type="button" className="btn" onClick={() => onPreviewFile(file.path)}>
                        <Eye size={12} /> Open
                      </button>
                    )}
                  </div>
                </div>
                {!isCollapsed && (mode === 'split' ? renderSplit(file) : renderUnified(file))}
              </section>
            );
          })}
        </>
      ) : (
        <section className="dp-clean-card">
          <div className="dp-clean-head">
            <div className={`dp-clean-icon ${run.summary.totalFindings > 0 ? 'dp-clean-icon-warn' : ''}`}>
              {run.summary.totalFindings === 0 ? <ShieldCheck size={20} /> : <AlertTriangle size={20} />}
            </div>
            <div>
              {run.summary.totalFindings === 0 ? (
                <>
                  <h3>No patches needed — verification passed</h3>
                  <p>
                    GateLoom scanned <b>{run.summary.totalFiles}</b> file{run.summary.totalFiles === 1 ? '' : 's'} and found <b>0 issues</b>. All parsed configs are clean, so no diff was generated.
                  </p>
                </>
              ) : (
                <>
                  <h3>No automatic patches applied</h3>
                  <p>
                    {run.summary.manualReview} finding(s) require manual review (for example pinning a real Docker digest or GitHub Action SHA — GateLoom never invents those values).
                  </p>
                </>
              )}
            </div>
          </div>

          {run.files.length > 0 && (
            <div>
              <div className="dp-section-lbl">Scanned files ({run.files.length})</div>
              <div className="dp-file-grid">
                {run.files.map((f) => (
                  <button
                    key={f.path}
                    type="button"
                    className="dp-scanned-row"
                    onClick={() => onPreviewFile?.(f.path)}
                    title={f.path}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.path}</span>
                    <span style={{ color: f.syntaxValid ? '#4ade80' : '#f87171', fontSize: 10 }}>
                      {f.syntaxValid ? 'parsed' : 'error'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {run.summary.checksPerformed.length > 0 && (
            <div>
              <div className="dp-section-lbl">Checks verified ({run.summary.checksPerformed.length})</div>
              <div className="dp-checks-list">
                {run.summary.checksPerformed.map((c) => (
                  <span key={c} className="dp-check-chip">
                    <CheckCircle2 size={10} style={{ color: '#4ade80', marginRight: 5, verticalAlign: '-1px' }} />
                    {c}
                  </span>
                ))}
              </div>
            </div>
          )}

          {onNavigate && (
            <div className="dp-clean-actions">
              {run.summary.totalFindings > 0 && (
                <button type="button" className="btn btn-primary" onClick={() => onNavigate('findings')}>
                  Open Findings
                </button>
              )}
              <button type="button" className="btn" onClick={() => onNavigate('graph')}>
                <GitBranch size={13} /> Blast-Radius Graph
              </button>
              <button type="button" className="btn" onClick={() => onNavigate('audit')}>
                <History size={13} /> Audit Trail
              </button>
            </div>
          )}
        </section>
      )}

      {run.patchAttempts.length > 0 && (
        <section className="card" style={{ marginBottom: 0 }}>
          <h3 style={{ marginTop: 0, marginBottom: 10, fontSize: 13 }}>
            Patch Verification Attempts ({run.patchAttempts.length})
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {run.patchAttempts.map((a) => {
              const ok = a.verificationStatus === 'passed';
              const isOpen = expandedAttempt === a.id;
              return (
                <div key={a.id} className="dp-attempt">
                  <div className="dp-attempt-head">
                    <span className="aud-seq">#{a.attemptNo}</span>
                    <span className={`aud-stage ${ok ? 'aud-stage-ok' : 'aud-stage-warn'}`}>
                      {a.verificationStatus}
                    </span>
                    <code>{a.filePath}</code>
                    <span className="muted" style={{ fontSize: 11 }}>{a.source}</span>
                    <span className="dp-check-chip" style={{ marginLeft: 'auto' }}>
                      {a.parseOk ? 'syntax OK' : 'syntax error'}
                    </span>
                    {a.unifiedDiff && (
                      <button type="button" className="btn" onClick={() => setExpandedAttempt(isOpen ? null : a.id)}>
                        {isOpen ? 'Hide diff' : 'View diff'}
                      </button>
                    )}
                  </div>
                  <div className="dp-attempt-meta">
                    <span className="dp-rule-chip">targeted: {a.targetedRuleIds.join(', ') || 'none'}</span>
                    <span className="dp-rule-chip dp-rule-chip-ok">cleared: {a.clearedRuleIds.join(', ') || 'none'}</span>
                    {a.newRegressionRuleIds.length > 0 && (
                      <span className="dp-rule-chip dp-rule-chip-err">
                        regressions: {a.newRegressionRuleIds.join(', ')}
                      </span>
                    )}
                    {a.summary && <span>· {a.summary}</span>}
                  </div>
                  {isOpen && a.unifiedDiff && (
                    <pre className="dif-code" style={{ borderRadius: 0, borderLeft: 'none', borderRight: 'none', borderBottom: 'none' }}>
                      {a.unifiedDiff}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
