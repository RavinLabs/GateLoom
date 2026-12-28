import { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Copy, Search } from 'lucide-react';
import type { ScanRun } from '../api.ts';
import './trajectory.css';

type FilterKind = 'all' | 'agent' | 'patch' | 'audit';

interface TrajectoryEvent {
  id: string;
  kind: 'agent' | 'patch' | 'audit';
  title: string;
  badge: string;
  status: 'ok' | 'warn' | 'err' | 'info';
  summary: string;
  durationMs?: number;
  hash?: string;
  detailJson: unknown;
}

export function TrajectoryView({ run }: { run: ScanRun | null }) {
  const [filter, setFilter] = useState<FilterKind>('all');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const events = useMemo<TrajectoryEvent[]>(() => {
    if (!run) return [];
    const list: TrajectoryEvent[] = [];

    for (const a of run.agents ?? []) {
      list.push({
        id: `agent:${a.id}`,
        kind: 'agent',
        title: a.name,
        badge: a.status,
        status: a.status === 'failed' ? 'err' : a.status === 'completed' ? 'ok' : 'info',
        summary: a.summary,
        durationMs: a.durationMs ?? 0,
        detailJson: a,
      });
    }

    for (const p of run.patchAttempts) {
      list.push({
        id: `patch:${p.id}`,
        kind: 'patch',
        title: `${p.filePath} (${p.targetedRuleIds.join(', ')})`,
        badge: p.verificationStatus,
        status: p.verificationStatus === 'passed' ? 'ok' : p.verificationStatus === 'manual_review' ? 'warn' : 'err',
        summary: p.summary,
        detailJson: p,
      });
    }

    for (const ev of run.auditTrail) {
      list.push({
        id: `audit:${ev.seq}`,
        kind: 'audit',
        title: `#${ev.seq} ${ev.stage} · ${ev.actor}`,
        badge: 'sha256',
        status: 'info',
        summary: ev.message,
        hash: ev.hash,
        detailJson: ev,
      });
    }

    return list;
  }, [run]);

  const maxDuration = useMemo(
    () => Math.max(1, ...events.map((e) => e.durationMs ?? 0)),
    [events]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((e) => {
      if (filter !== 'all' && e.kind !== filter) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q) ||
        e.badge.toLowerCase().includes(q)
      );
    });
  }, [events, filter, query]);

  if (!run) {
    return <p className="bd-empty">Run a scan to inspect the full agent trajectory, durations, patch checks, and audit steps.</p>;
  }

  function copyJson(ev: TrajectoryEvent) {
    navigator.clipboard?.writeText(JSON.stringify(ev.detailJson, null, 2)).catch(() => {});
    setCopiedId(ev.id);
    setTimeout(() => setCopiedId((prev) => (prev === ev.id ? null : prev)), 1400);
  }

  return (
    <div className="traj-root">
      <div className="traj-toolbar">
        <div className="traj-filters" role="tablist" aria-label="Trajectory filters">
          {(['all', 'agent', 'patch', 'audit'] as FilterKind[]).map((k) => {
            const count = k === 'all' ? events.length : events.filter((e) => e.kind === k).length;
            return (
              <button
                key={k}
                role="tab"
                aria-selected={filter === k}
                className={`traj-filter-btn ${filter === k ? 'traj-filter-active' : ''}`}
                onClick={() => setFilter(k)}
              >
                {k} <span>{count}</span>
              </button>
            );
          })}
        </div>
        <div className="traj-search">
          <Search size={12} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter trajectory…"
            aria-label="Filter trajectory events"
          />
        </div>
      </div>

      <div className="traj-list">
        {filtered.length === 0 ? (
          <p className="bd-empty">No trajectory events match the current filter.</p>
        ) : (
          filtered.map((ev) => {
            const isOpen = expandedId === ev.id;
            const barPct = ev.durationMs !== undefined ? Math.max(4, Math.round((ev.durationMs / maxDuration) * 100)) : 0;
            return (
              <div key={ev.id} className={`traj-item traj-${ev.status}`}>
                <button
                  className="traj-row"
                  onClick={() => setExpandedId(isOpen ? null : ev.id)}
                  aria-expanded={isOpen}
                >
                  <span className="traj-chevron">{isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}</span>
                  <span className={`traj-kind traj-kind-${ev.kind}`}>{ev.kind}</span>
                  <span className="traj-title">{ev.title}</span>
                  <span className={`traj-badge traj-badge-${ev.status}`}>{ev.badge}</span>
                  {ev.durationMs !== undefined && (
                    <span className="traj-dur-wrap" title={`${ev.durationMs}ms`}>
                      <span className="traj-dur-track">
                        <span className="traj-dur-fill" style={{ width: `${barPct}%` }} />
                      </span>
                      <code>{ev.durationMs}ms</code>
                    </span>
                  )}
                  {ev.hash && <code className="traj-hash">{ev.hash.slice(0, 10)}…</code>}
                </button>
                {isOpen && (
                  <div className="traj-detail">
                    <div className="traj-detail-head">
                      <span className="traj-summary">{ev.summary}</span>
                      <button className="traj-copy-btn" onClick={() => copyJson(ev)}>
                        {copiedId === ev.id ? <Check size={12} /> : <Copy size={12} />}
                        {copiedId === ev.id ? 'Copied' : 'Copy JSON'}
                      </button>
                    </div>
                    <pre className="traj-json">{JSON.stringify(ev.detailJson, null, 2)}</pre>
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
