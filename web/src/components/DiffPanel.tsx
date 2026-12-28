import { useMemo, useState } from 'react';
import { Check, CheckCircle2, Copy, Download, FileDiff, ShieldCheck } from 'lucide-react';
import type { ScanRun } from '../api.ts';
import './panels.css';

export function DiffPanel({ run }: { run: ScanRun }) {
  const [copied, setCopied] = useState(false);

  const stats = useMemo(() => {
    if (!run.combinedDiff) return { adds: 0, dels: 0, files: 0 };
    const lines = run.combinedDiff.split('\n');
    let adds = 0;
    let dels = 0;
    let files = 0;
    for (const l of lines) {
      if (l.startsWith('diff --git ') || l.startsWith('--- a/')) files += 1;
      if (l.startsWith('+') && !l.startsWith('+++')) adds += 1;
      if (l.startsWith('-') && !l.startsWith('---')) dels += 1;
    }
    return { adds, dels, files: Math.max(1, files) };
  }, [run.combinedDiff]);

  async function copyDiff() {
    if (!run.combinedDiff) return;
    try {
      await navigator.clipboard.writeText(run.combinedDiff);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  }

  return (
    <div className="pnl-root">
      <section className="pnl-hero">
        <div className="pnl-hero-left">
          <h2 className="pnl-title">
            <FileDiff size={18} style={{ color: 'var(--accent)' }} />
            <span>Verified Patch Diff</span>
            {run.combinedDiff && (
              <span className="pnl-status-pill pnl-status-ok">
                +{stats.adds} / -{stats.dels}
              </span>
            )}
          </h2>
          <p className="pnl-sub">
            {run.combinedDiff
              ? `${stats.files} file(s) patched · ${run.patchAttempts.length} verification attempt(s) · re-parsed & checked for regressions`
              : `${run.summary.totalFindings} finding(s) · ${run.summary.fixedVerified} auto-fixed · ${run.summary.manualReview} manual review`}
          </p>
        </div>
        {run.combinedDiff && (
          <div className="pnl-actions">
            <button type="button" className="btn" onClick={() => void copyDiff()}>
              {copied ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy diff</>}
            </button>
            <a className="btn" href={`/api/scans/${run.id}/diff`} download>
              <Download size={13} /> Download .diff
            </a>
          </div>
        )}
      </section>

      {run.combinedDiff ? (
        <pre className="dif-code" aria-label="Unified verified git diff">
          {run.combinedDiff.split('\n').map((line, i) => {
            const cls =
              line.startsWith('diff --git') || line.startsWith('---') || line.startsWith('+++')
                ? 'dif-line dif-line-header'
                : line.startsWith('@@')
                  ? 'dif-line dif-line-hunk'
                  : line.startsWith('+')
                    ? 'dif-line dif-line-add'
                    : line.startsWith('-')
                      ? 'dif-line dif-line-del'
                      : 'dif-line';
            return (
              <span key={i} className={cls}>
                {line || ' '}
              </span>
            );
          })}
        </pre>
      ) : (
        <div className="dif-empty">
          {run.summary.totalFindings === 0 ? (
            <>
              <ShieldCheck size={24} style={{ color: '#4ade80' }} />
              <h3>No patches needed</h3>
              <p>
                This scan found <b>0 issues</b> in {run.summary.totalFiles} scanned file(s), so no automatic diff was generated.
                Try opening a <code>cross-file-secret-leak</code> scan from <b>Scan Runs</b> to inspect a full verified multi-file diff.
              </p>
            </>
          ) : (
            <>
              <CheckCircle2 size={24} style={{ color: '#fbbf24' }} />
              <h3>No automatic patches applied</h3>
              <p>
                {run.summary.manualReview} finding(s) require manual review (for example pinning a real Docker digest or GitHub Action SHA — GateLoom never invents those values). Review them in <b>Findings</b>.
              </p>
            </>
          )}
        </div>
      )}

      {run.patchAttempts.length > 0 && (
        <section className="card" style={{ marginBottom: 0 }}>
          <h3 style={{ marginTop: 0, marginBottom: 10, fontSize: 13 }}>
            Patch Verification Attempts ({run.patchAttempts.length})
          </h3>
          <div className="dif-attempts">
            {run.patchAttempts.map((a) => {
              const ok = a.verificationStatus === 'passed';
              return (
                <div key={a.id} className="dif-attempt">
                  <span className="aud-seq">#{a.attemptNo}</span>
                  <span className={`aud-stage ${ok ? 'aud-stage-ok' : 'aud-stage-warn'}`}>
                    {a.verificationStatus}
                  </span>
                  <code>{a.filePath}</code>
                  <span className="dif-attempt-meta">
                    targeted [{a.targetedRuleIds.join(', ') || 'none'}] · cleared [{a.clearedRuleIds.join(', ') || 'none'}]
                    {a.newRegressionRuleIds.length > 0 ? ` · regressions [${a.newRegressionRuleIds.join(', ')}]` : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
