import type { ScanRun } from '../api.ts';
import { statusClass } from './statusClass.ts';

export function FindingsList({ run }: { run: ScanRun }) {
  return (
    <section className="card">
      <h2>Findings ({run.findings.length})</h2>
      <div className="list">
        {run.findings.map((f) => (
          <div key={f.id} className="finding-item">
            <div className="finding-head">
              <span className={`badge ${statusClass(f.status)}`}>{f.status}</span>
              <span className="rule-tag">{f.ruleId}</span>
              <span className="sev-tag">{f.severity}</span>
              <code>{f.filePath}:{f.line}</code>
            </div>
            <div className="finding-title">{f.title}</div>
            <code className="snippet">{f.snippet}</code>
            {f.contextNote && <div className="ctx-note">{f.contextNote}</div>}
            <div className="hint">{f.remediationHint}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
