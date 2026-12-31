import { History, RefreshCw } from 'lucide-react';
import type { ScanListItem } from '../../api/api.ts';
interface HistoryPanelProps {
  scans: ScanListItem[];
  loading: boolean;
  onSelect: (id: string) => void;
  onRefresh: () => void;
}
export function HistoryPanel({ scans, loading, onSelect, onRefresh }: HistoryPanelProps) {
  return (
    <section className="card">
      <div className="section-head">
        <h2><History size={18} /> Scan Runs ({scans.length})</h2>
        <button className="btn btn-ghost" onClick={onRefresh} disabled={loading}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>
      {scans.length === 0 ? (
        <p className="muted">No scans yet. Scan a GitHub repo URL, connect your GitHub, or give a local workspace path.</p>
      ) : (
        <div className="history-list">
          {scans.map((s) => (
            <button key={s.id} className="history-item" onClick={() => onSelect(s.id)}>
              <span className="history-main">
                <code>{s.sourceRef}</code>
                <span className="muted">
                  {s.sourceType} · {new Date(s.createdAt).toLocaleString()} · {s.llmMode}
                </span>
              </span>
              <span className="history-stats">
                <span className="sev-tag">{s.summary?.totalFindings ?? 0} findings</span>
                <span className="badge badge-green">{s.summary?.fixedVerified ?? 0} verified</span>
                <span className="badge badge-amber">{s.summary?.manualReview ?? 0} manual</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
