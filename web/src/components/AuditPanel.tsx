import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { ScanRun } from '../api.ts';
import './panels.css';

function stageTone(stage: string): string {
  const s = stage.toUpperCase();
  if (s.includes('COMPLETED') || s.includes('VERIF') || s.includes('PASS')) return 'aud-stage-ok';
  if (s.includes('FAIL') || s.includes('WARN') || s.includes('MANUAL')) return 'aud-stage-warn';
  if (s.includes('AGENT') || s.includes('INGEST')) return 'aud-stage-agent';
  return '';
}

export function AuditPanel({ run }: { run: ScanRun }) {
  const [query, setQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [expandedSeq, setExpandedSeq] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  const stages = useMemo(() => {
    const groups = new Set<string>();
    for (const ev of run.auditTrail) {
      groups.add(ev.stage.split('/')[0]);
    }
    return ['all', ...groups];
  }, [run.auditTrail]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return run.auditTrail.filter((ev) => {
      if (stageFilter !== 'all' && !ev.stage.startsWith(stageFilter)) return false;
      if (!q) return true;
      return `${ev.seq} ${ev.stage} ${ev.actor} ${ev.message} ${ev.hash}`.toLowerCase().includes(q);
    });
  }, [run.auditTrail, stageFilter, query]);

  const headHash = run.auditTrail[run.auditTrail.length - 1]?.hash ?? '—';

  async function copyJson() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(run.auditTrail, null, 2));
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
            {run.auditChainValid ? (
              <ShieldCheck size={18} style={{ color: '#4ade80' }} />
            ) : (
              <ShieldAlert size={18} style={{ color: '#f87171' }} />
            )}
            <span>Audit Trail</span>
            <span className={`pnl-status-pill ${run.auditChainValid ? 'pnl-status-ok' : 'pnl-status-err'}`}>
              {run.auditChainValid ? 'SHA-256 CHAIN VALID' : 'CHAIN BROKEN'}
            </span>
          </h2>
          <p className="pnl-sub">
            {run.auditTrail.length} immutable event(s) · head hash {headHash.slice(0, 16)}… · every event links prevHash → hash
          </p>
        </div>
        <div className="pnl-actions">
          <button type="button" className="btn" onClick={() => void copyJson()}>
            {copied ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy JSON</>}
          </button>
          <a className="btn" href={`/api/scans/${run.id}/audit`} download>
            <Download size={13} /> audit.json
          </a>
        </div>
      </section>

      <div className="pnl-toolbar">
        <div className="pnl-pills" role="tablist" aria-label="Filter audit events by stage">
          {stages.map((st) => (
            <button
              key={st}
              type="button"
              className={`pnl-pill ${stageFilter === st ? 'active' : ''}`}
              onClick={() => setStageFilter(st)}
            >
              {st}
            </button>
          ))}
        </div>
        <label className="pnl-search">
          <Search size={13} />
          <input
            type="text"
            placeholder="Search stage, message, hash…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>

      <div className="aud-list">
        {filtered.length === 0 ? (
          <div className="dif-empty">
            <CheckCircle2 size={20} style={{ color: 'var(--faint)' }} />
            <p>No audit events match your current filter.</p>
          </div>
        ) : (
          filtered.map((ev) => {
            const isOpen = expandedSeq === ev.seq;
            return (
              <div key={ev.seq} className={`aud-card ${isOpen ? 'open' : ''}`}>
                <button
                  type="button"
                  className="aud-row"
                  onClick={() => setExpandedSeq((prev) => (prev === ev.seq ? null : ev.seq))}
                >
                  {isOpen ? <ChevronDown size={13} style={{ color: 'var(--muted)', flexShrink: 0 }} /> : <ChevronRight size={13} style={{ color: 'var(--faint)', flexShrink: 0 }} />}
                  <span className="aud-seq">#{ev.seq}</span>
                  <span className={`aud-stage ${stageTone(ev.stage)}`}>{ev.stage}</span>
                  <span className="aud-msg">{ev.message}</span>
                  <code className="aud-hash" title={ev.hash}>{ev.hash.slice(0, 12)}…</code>
                </button>
                {isOpen && (
                  <div className="aud-detail">
                    <div className="aud-kv">
                      <span>Actor</span>
                      <code>{ev.actor}</code>
                    </div>
                    <div className="aud-kv">
                      <span>Timestamp</span>
                      <code>{new Date(ev.timestamp).toLocaleString()} ({ev.timestamp})</code>
                    </div>
                    <div className="aud-kv" style={{ gridColumn: '1 / -1' }}>
                      <span>Previous Hash</span>
                      <code>{ev.prevHash}</code>
                    </div>
                    <div className="aud-kv" style={{ gridColumn: '1 / -1' }}>
                      <span>Event Hash (SHA-256)</span>
                      <code>{ev.hash}</code>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
