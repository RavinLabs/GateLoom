import { CheckCircle2 } from 'lucide-react';
import type { ScanRun } from '../api.ts';

export function AuditPanel({ run }: { run: ScanRun }) {
  return (
    <section className="card">
      <h2><CheckCircle2 size={16} /> Audit Trail (SHA-256 Chained) — chain {run.auditChainValid ? 'VALID' : 'BROKEN'}</h2>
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
