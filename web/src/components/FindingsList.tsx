import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { ScanRun } from '../api.ts';
import { statusClass } from './statusClass.ts';

interface FindingsListProps {
  run: ScanRun;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

const SEVERITIES = ['', 'critical', 'high', 'medium', 'low'];
const STATUSES = ['', 'open', 'fixed_verified', 'manual_review', 'suppressed_context'];

export function FindingsList({ run, selectedId, onSelect }: FindingsListProps) {
  const [severity, setSeverity] = useState('');
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState('');

  const visible = useMemo(
    () =>
      run.findings.filter(
        (f) =>
          (!severity || f.severity === severity) &&
          (!status || f.status === status) &&
          (!query ||
            f.ruleId.toLowerCase().includes(query.toLowerCase()) ||
            f.title.toLowerCase().includes(query.toLowerCase()) ||
            f.filePath.toLowerCase().includes(query.toLowerCase()))
      ),
    [run.findings, severity, status, query]
  );

  const selected = run.findings.find((f) => f.id === selectedId) ?? null;

  return (
    <section className="card">
      <h2>Findings ({visible.length} of {run.findings.length})</h2>
      <div className="filters-row">
        <input
          type="search"
          placeholder="Search rule, title, file…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search findings"
        />
        <select value={severity} onChange={(e) => setSeverity(e.target.value)} aria-label="Filter by severity">
          {SEVERITIES.map((s) => (
            <option key={s} value={s}>{s ? s : 'All severities'}</option>
          ))}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          {STATUSES.map((s) => (
            <option key={s} value={s}>{s ? s.replace(/_/g, ' ') : 'All statuses'}</option>
          ))}
        </select>
      </div>

      <div className="list">
        {visible.map((f) => (
          <button
            key={f.id}
            className={`finding-item finding-btn ${f.id === selectedId ? 'finding-selected' : ''}`}
            onClick={() => onSelect(f.id === selectedId ? null : f.id)}
          >
            <div className="finding-head">
              <span className={`badge ${statusClass(f.status)}`}>{f.status}</span>
              <span className="rule-tag">{f.ruleId}</span>
              <span className="sev-tag">{f.severity}</span>
              <code>{f.filePath}:{f.line}</code>
            </div>
            <div className="finding-title">{f.title}</div>
          </button>
        ))}
        {visible.length === 0 && <p className="muted">No findings match the current filters.</p>}
      </div>

      {selected && (
        <aside className="detail-drawer" aria-label="Finding details">
          <div className="section-head">
            <strong>{selected.ruleId} — {selected.title}</strong>
            <button className="btn btn-ghost" onClick={() => onSelect(null)} aria-label="Close details">
              <X size={14} />
            </button>
          </div>
          <div className="finding-head">
            <span className={`badge ${statusClass(selected.status)}`}>{selected.status}</span>
            <span className="sev-tag">{selected.severity}</span>
            <code>{selected.filePath}:{selected.line}</code>
          </div>
          <code className="snippet">{selected.snippet}</code>
          <p>{selected.description}</p>
          {selected.contextNote && <div className="ctx-note">{selected.contextNote}</div>}
          <div className="hint"><strong>Remediation:</strong> {selected.remediationHint}</div>
        </aside>
      )}
    </section>
  );
}
