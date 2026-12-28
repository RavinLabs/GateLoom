import { CheckCircle2, Terminal } from 'lucide-react';
import type { ScanRun } from '../api.ts';

export function DiffPanel({ run }: { run: ScanRun }) {
  return (
    <section className="card">
      <h2><Terminal size={18} /> Unified Verified Patch Diff</h2>
      {run.combinedDiff ? (
        <pre className="diff-box">{run.combinedDiff}</pre>
      ) : (
        <p className="muted">No automatic verified patches were applied. See manual_review items.</p>
      )}

      <h3 className="subhead"><CheckCircle2 size={16} /> Audit Trail (SHA-256 Chained)</h3>
      <div className="audit-list">
        {run.auditTrail.map((ev) => (
          <div key={ev.seq} className="audit-item">
            <span className="audit-seq">#{ev.seq}</span>
            <span className="role-pill">{ev.stage}</span>
            <span className="audit-msg">{ev.message}</span>
            <code className="hash">{ev.hash.slice(0, 12)}…</code>
          </div>
        ))}
      </div>
    </section>
  );
}
