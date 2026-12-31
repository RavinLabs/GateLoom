import { useState } from 'react';
import { Bot } from 'lucide-react';
import type { AgentRecord } from '../../api/api.ts';

type RoleFilter = 'all' | 'scanner' | 'patcher' | 'pipeline';

function parseRole(name: string): { role: string; target: string; color: string; group: RoleFilter } {
  const idx = name.indexOf(':');
  const rawRole = (idx > 0 ? name.slice(0, idx) : name).toLowerCase();
  const target = idx > 0 ? name.slice(idx + 1) : '';
  if (rawRole === 'scanner') return { role: 'Scanner', target, color: '#38bdf8', group: 'scanner' };
  if (rawRole === 'patcher') return { role: 'Patcher', target, color: '#4ade80', group: 'patcher' };
  if (rawRole === 'correlator') return { role: 'Correlator', target, color: '#c084fc', group: 'pipeline' };
  if (rawRole === 'advisor') return { role: 'Advisor', target, color: '#fbbf24', group: 'pipeline' };
  if (rawRole === 'auditor') return { role: 'Auditor', target, color: '#22d3ee', group: 'pipeline' };
  if (rawRole === 'supervisor') return { role: 'Supervisor', target, color: '#4ade80', group: 'pipeline' };
  return { role: rawRole, target, color: '#94a3b8', group: 'pipeline' };
}

function cleanSummary(summary: string, target: string): string {
  if (!target) return summary;
  return summary
    .replace(new RegExp(`^(scan|patch\\+verify)\\s+${target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*`, 'i'), '')
    .trim() || summary;
}

function fmtDuration(ms?: number): string {
  if (ms === undefined) return '—';
  return ms < 1 ? '<1ms' : `${ms}ms`;
}

function statusBadge(status: AgentRecord['status']): string {
  if (status === 'completed') return 'badge-green';
  if (status === 'failed') return 'badge-red';
  return 'badge-amber';
}

export function AgentSwarmPanel({ agents }: { agents: AgentRecord[] }) {
  const [filter, setFilter] = useState<RoleFilter>('all');
  const failed = agents.filter((a) => a.status === 'failed').length;
  const completed = agents.filter((a) => a.status === 'completed').length;
  const supervisor = agents.find((a) => a.name.toLowerCase() === 'supervisor');
  const workers = agents.filter((a) => a !== supervisor);

  const visible = workers.filter((a) => filter === 'all' || parseRole(a.name).group === filter);
  const counts = {
    all: workers.length,
    scanner: workers.filter((a) => parseRole(a.name).group === 'scanner').length,
    patcher: workers.filter((a) => parseRole(a.name).group === 'patcher').length,
    pipeline: workers.filter((a) => parseRole(a.name).group === 'pipeline').length,
  };

  return (
    <section className="card ov-card">
      <div className="ov-card-head" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0 }}><Bot size={14} /> Agent Swarm ({agents.length} agents)</h3>
          <span className="ov-chip-muted">
            {completed} completed{failed > 0 ? ` · ${failed} failed (isolated)` : ''}
          </span>
        </div>
        {workers.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {(['all', 'scanner', 'patcher', 'pipeline'] as const).map((tab) => {
              if (tab !== 'all' && counts[tab] === 0) return null;
              const active = filter === tab;
              const label =
                tab === 'all'
                  ? `All (${counts.all})`
                  : tab === 'scanner'
                    ? `Scanners (${counts.scanner})`
                    : tab === 'patcher'
                      ? `Patchers (${counts.patcher})`
                      : `Pipeline (${counts.pipeline})`;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  style={{
                    padding: '3px 8px',
                    borderRadius: 6,
                    fontSize: 11,
                    cursor: 'pointer',
                    border: `1px solid ${active ? 'rgba(56,189,248,0.55)' : 'var(--border)'}`,
                    background: active ? 'rgba(56,189,248,0.14)' : 'transparent',
                    color: active ? 'var(--text)' : 'var(--muted)',
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {supervisor && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '76px 86px minmax(0, 1fr) 56px',
            alignItems: 'center',
            gap: 10,
            padding: '9px 12px',
            borderRadius: 8,
            border: '1px solid rgba(74, 222, 128, 0.28)',
            background: 'rgba(74, 222, 128, 0.06)',
            fontSize: 12,
          }}
        >
          <span className={`badge ${statusBadge(supervisor.status)}`} style={{ justifyContent: 'center', width: '100%' }}>
            {supervisor.status === 'completed' ? 'DONE' : supervisor.status.toUpperCase()}
          </span>
          <span
            style={{
              display: 'inline-flex',
              justifyContent: 'center',
              fontFamily: 'var(--font-mono)',
              fontSize: 9.5,
              fontWeight: 600,
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              padding: '3px 6px',
              borderRadius: 5,
              border: '1px solid rgba(74,222,128,0.35)',
              background: 'rgba(74,222,128,0.1)',
              color: '#4ade80',
            }}
          >
            Supervisor
          </span>
          <span style={{ color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {supervisor.summary}
          </span>
          <span className="hash" style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
            {fmtDuration(supervisor.durationMs)}
          </span>
        </div>
      )}

      {visible.length > 0 && (
        <div className="audit-list" style={{ maxHeight: 300 }}>
          {visible.map((a) => {
            const meta = parseRole(a.name);
            const detail = cleanSummary(a.summary, meta.target);
            const showDetail = detail && detail !== meta.target && detail.toLowerCase() !== a.name.toLowerCase();
            return (
              <div
                key={a.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '76px 86px minmax(0, 1fr) 56px',
                  alignItems: 'center',
                  gap: 10,
                  padding: '7px 12px',
                  borderRadius: 8,
                  background: 'var(--bg)',
                  border: '1px solid var(--border)',
                  fontSize: 12,
                }}
              >
                <span className={`badge ${statusBadge(a.status)}`} style={{ justifyContent: 'center', width: '100%' }}>
                  {a.status === 'completed' ? 'DONE' : a.status.toUpperCase()}
                </span>
                <span
                  style={{
                    display: 'inline-flex',
                    justifyContent: 'center',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 9.5,
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    padding: '3px 6px',
                    borderRadius: 5,
                    border: `1px solid ${meta.color}44`,
                    background: `${meta.color}14`,
                    color: meta.color,
                  }}
                >
                  {meta.role}
                </span>
                <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {meta.target ? (
                    <>
                      <code style={{ fontSize: 11.5, color: 'var(--text)' }}>{meta.target}</code>
                      {showDetail && <span className="muted" style={{ marginLeft: 8, fontSize: 11 }}>{detail}</span>}
                    </>
                  ) : (
                    <span className="audit-msg">{detail}</span>
                  )}
                </span>
                <span className="hash" style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                  {fmtDuration(a.durationMs)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
