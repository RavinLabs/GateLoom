import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { ScanRun } from '../../api/api.ts';
import './panels.css';

function stageTone(stage: string): string {
  const s = stage.toUpperCase();
  if (s.includes('COMPLETED') || s.includes('VERIF') || s.includes('PASS')) return 'aud-stage-ok';
  if (s.includes('FAIL') || s.includes('WARN') || s.includes('MANUAL')) return 'aud-stage-warn';
  if (s.includes('AGENT') || s.includes('INGEST')) return 'aud-stage-agent';
  return '';
}

function stageGroup(stage: string): string {
  return stage.split('/')[0];
}

export function AuditPanel({ run }: { run: ScanRun }) {
  const [query, setQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [expandedSeq, setExpandedSeq] = useState<number | null>(null);
  const [expandAll, setExpandAll] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<{ ok: boolean; checked: number; brokenAt?: number } | null>(null);

  const stageCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const ev of run.auditTrail) {
      const g = stageGroup(ev.stage);
      map.set(g, (map.get(g) ?? 0) + 1);
    }
    return map;
  }, [run.auditTrail]);

  const stages = useMemo(() => ['all', ...stageCounts.keys()], [stageCounts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return run.auditTrail.filter((ev) => {
      if (stageFilter !== 'all' && stageGroup(ev.stage) !== stageFilter) return false;
      if (!q) return true;
      return `${ev.seq} ${ev.stage} ${ev.actor} ${ev.message} ${ev.hash} ${ev.prevHash}`.toLowerCase().includes(q);
    });
  }, [run.auditTrail, stageFilter, query]);

  const headHash = run.auditTrail[run.auditTrail.length - 1]?.hash ?? '—';
  const hasFilters = stageFilter !== 'all' || query.trim().length > 0;

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1500);
  };

  function verifyChainLinks() {
    let brokenAt: number | undefined;
    for (let i = 1; i < run.auditTrail.length; i += 1) {
      if (run.auditTrail[i].prevHash !== run.auditTrail[i - 1].hash) {
        brokenAt = run.auditTrail[i].seq;
        break;
      }
    }
    setVerifyResult({
      ok: run.auditChainValid && brokenAt === undefined,
      checked: run.auditTrail.length,
      brokenAt,
    });
  }

  function exportCsv() {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = [
      ['seq', 'timestamp', 'stage', 'actor', 'message', 'prevHash', 'hash'].join(','),
      ...filtered.map((ev) =>
        [ev.seq, ev.timestamp, ev.stage, ev.actor, ev.message, ev.prevHash, ev.hash].map(esc).join(','),
      ),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gateloom-audit-${run.id.slice(0, 8)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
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
            {run.auditTrail.length} immutable event(s) · head hash{' '}
            <button
              type="button"
              onClick={() => headHash !== '—' && copyText('head', headHash)}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--accent)',
                fontFamily: 'var(--font-mono)',
                fontSize: 'inherit',
                padding: 0,
                cursor: headHash !== '—' ? 'pointer' : 'default',
              }}
              title={headHash !== '—' ? 'Click to copy full head hash' : undefined}
            >
              {copiedKey === 'head' ? 'copied!' : `${headHash.slice(0, 16)}…`}
            </button>{' '}
            · every event links prevHash → hash
          </p>
        </div>
        <div className="pnl-actions">
          <button type="button" className="btn" onClick={verifyChainLinks}>
            <ShieldCheck size={13} />{' '}
            {verifyResult
              ? verifyResult.ok
                ? `Verified ${verifyResult.checked}/${verifyResult.checked}`
                : `Broken at #${verifyResult.brokenAt ?? '?'}`
              : 'Verify chain'}
          </button>
          <button type="button" className="btn" onClick={() => copyText('json', JSON.stringify(run.auditTrail, null, 2))}>
            {copiedKey === 'json' ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy JSON</>}
          </button>
          <button type="button" className="btn" onClick={exportCsv} disabled={filtered.length === 0}>
            <Download size={13} /> CSV
          </button>
          <a className="btn" href={`/api/scans/${run.id}/audit`} download>
            <Download size={13} /> audit.json
          </a>
        </div>
      </section>

      <div className="pnl-toolbar">
        <div className="pnl-pills" role="tablist" aria-label="Filter audit events by stage">
          {stages.map((st) => {
            const count = st === 'all' ? run.auditTrail.length : (stageCounts.get(st) ?? 0);
            return (
              <button
                key={st}
                type="button"
                className={`pnl-pill ${stageFilter === st ? 'active' : ''}`}
                onClick={() => setStageFilter(st)}
              >
                {st} <span style={{ opacity: 0.65 }}>({count})</span>
              </button>
            );
          })}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <label className="pnl-search">
            <Search size={13} />
            <input
              type="text"
              placeholder="Search stage, message, hash…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setExpandAll((v) => !v);
              setExpandedSeq(null);
            }}
          >
            {expandAll ? 'Collapse all' : 'Expand all'}
          </button>
          {hasFilters && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                setStageFilter('all');
                setQuery('');
              }}
            >
              <RotateCcw size={12} /> Clear
            </button>
          )}
        </div>
      </div>

      <div className="aud-list">
        {filtered.length === 0 ? (
          <div className="dif-empty">
            <CheckCircle2 size={20} style={{ color: 'var(--faint)' }} />
            <p>No audit events match your current filter.</p>
          </div>
        ) : (
          filtered.map((ev) => {
            const isOpen = expandAll || expandedSeq === ev.seq;
            return (
              <div key={ev.seq} className={`aud-card ${isOpen ? 'open' : ''}`}>
                <button
                  type="button"
                  className="aud-row"
                  onClick={() => {
                    if (expandAll) setExpandAll(false);
                    setExpandedSeq((prev) => (prev === ev.seq ? null : ev.seq));
                  }}
                >
                  {isOpen ? (
                    <ChevronDown size={13} style={{ color: 'var(--muted)', flexShrink: 0 }} />
                  ) : (
                    <ChevronRight size={13} style={{ color: 'var(--faint)', flexShrink: 0 }} />
                  )}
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
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <code style={{ wordBreak: 'break-all' }}>{ev.prevHash}</code>
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '2px 7px', fontSize: 10.5 }}
                          onClick={() => copyText(`prev-${ev.seq}`, ev.prevHash)}
                        >
                          {copiedKey === `prev-${ev.seq}` ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    </div>
                    <div className="aud-kv" style={{ gridColumn: '1 / -1' }}>
                      <span>Event Hash (SHA-256)</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <code style={{ wordBreak: 'break-all' }}>{ev.hash}</code>
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '2px 7px', fontSize: 10.5 }}
                          onClick={() => copyText(`hash-${ev.seq}`, ev.hash)}
                        >
                          {copiedKey === `hash-${ev.seq}` ? 'Copied' : 'Copy'}
                        </button>
                      </div>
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
