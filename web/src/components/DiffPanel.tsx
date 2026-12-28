import { Terminal } from 'lucide-react';
import type { ScanRun } from '../api.ts';

export function DiffPanel({ run }: { run: ScanRun }) {
  return (
    <section className="card">
      <h2><Terminal size={18} /> Unified Verified Patch Diff</h2>
      {run.combinedDiff ? (
        <pre className="diff-box">{run.combinedDiff}</pre>
      ) : (
        <p className="muted">No automatic verified patches were applied. See manual_review items in Findings.</p>
      )}
      {run.patchAttempts.length > 0 && (
        <>
          <h3 className="subhead">Patch Attempts</h3>
          <div className="audit-list">
            {run.patchAttempts.map((a) => (
              <div key={a.id} className="audit-item">
                <span className="audit-seq">#{a.attemptNo}</span>
                <span className="role-pill">{a.verificationStatus}</span>
                <span className="audit-msg">
                  {a.filePath} · targeted [{a.targetedRuleIds.join(', ')}] · cleared [{a.clearedRuleIds.join(', ')}]
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
