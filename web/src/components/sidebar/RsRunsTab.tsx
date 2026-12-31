import { RefreshCw } from 'lucide-react';
import type { ScanListItem, ScanRun } from '../../api/api.ts';
interface RsRunsTabProps {
  history: ScanListItem[];
  run: ScanRun | null;
  onOpenScan: (id: string) => void;
  onRefreshHistory: () => void;
}
export function RsRunsTab({ history, run, onOpenScan, onRefreshHistory }: RsRunsTabProps) {
  return (
              <div>
                <div className="section-head" style={{ marginBottom: 10 }}>
                  <span style={{ fontSize: 12, fontWeight: 600 }}>Scan Runs ({history.length})</span>
                  <button className="btn btn-ghost" onClick={onRefreshHistory} title="Refresh saved scan runs">
                    <RefreshCw size={12} /> Refresh
                  </button>
                </div>
                {history.length === 0 ? (
                  <p className="muted" style={{ fontSize: 12 }}>No saved scan runs yet.</p>
                ) : (
                  <div className="history-list">
                    {history.map((s) => (
                      <button
                        key={s.id}
                        className={`history-item ${run?.id === s.id ? 'rs-file-active' : ''}`}
                        onClick={() => onOpenScan(s.id)}
                        style={{ padding: '9px 10px', textAlign: 'left' }}
                      >
                        <span className="history-main" style={{ minWidth: 0 }}>
                          <code style={{ fontSize: 11.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block' }}>
                            {s.sourceRef.replace(/^https:\/\/github\.com\//, '')}
                          </code>
                          <span className="muted" style={{ fontSize: 10.5 }}>
                            {s.id} · {s.sourceType} · {new Date(s.createdAt).toLocaleTimeString()}
                          </span>
                        </span>
                        <span className="history-stats" style={{ flexWrap: 'wrap', gap: 4 }}>
                          <span className="sev-tag" style={{ fontSize: 10 }}>{s.summary?.totalFindings ?? 0}f</span>
                          <span className="badge badge-green" style={{ fontSize: 9.5 }}>{s.summary?.fixedVerified ?? 0}✓</span>
                          {(s.summary?.manualReview ?? 0) > 0 && (
                            <span className="badge badge-amber" style={{ fontSize: 9.5 }}>{s.summary?.manualReview ?? 0}m</span>
                          )}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
  );
}
