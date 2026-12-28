import { useMemo, useState } from 'react';
import { Code2, Download, FileCode2, Layers, MessageSquare, ScrollText, ShieldAlert, Settings2 } from 'lucide-react';
import type { ScanRun } from '../api.ts';
import { computeContextStats, formatTokens, type ContextCategoryId } from '../contextStats.ts';
import './contextPanel.css';

function CategoryIcon({ id }: { id: ContextCategoryId }) {
  if (id === 'configs') return <FileCode2 size={13} />;
  if (id === 'findings') return <ShieldAlert size={13} />;
  if (id === 'diffs') return <Code2 size={13} />;
  if (id === 'audit') return <ScrollText size={13} />;
  if (id === 'messages') return <MessageSquare size={13} />;
  return <Settings2 size={13} />;
}

export function ContextRing({ pct, size = 16 }: { pct: number; size?: number }) {
  const r = (size - 3) / 2;
  const circ = 2 * Math.PI * r;
  const dash = circ * (Math.max(0, Math.min(100, pct)) / 100);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="ctx-ring" aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={2.2} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={pct > 75 ? '#f87171' : '#e4e4e7'}
        strokeWidth={2.2}
        strokeDasharray={`${dash} ${circ}`}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  );
}

export function ContextPanel({
  run,
  messageCount = 0,
  messageChars = 0,
}: {
  run: ScanRun | null;
  messageCount?: number;
  messageChars?: number;
}) {
  const [selected, setSelected] = useState<ContextCategoryId | null>(null);
  const [showRaw, setShowRaw] = useState(false);

  const stats = useMemo(
    () => computeContextStats(run, messageCount, messageChars),
    [run, messageCount, messageChars]
  );

  const maxBar = useMemo(
    () => Math.max(1, ...stats.timeline.map((t) => t.tokens)),
    [stats.timeline]
  );

  const colorMap = useMemo(() => {
    const m = new Map<ContextCategoryId, string>();
    for (const c of stats.categories) m.set(c.id, c.color);
    return m;
  }, [stats.categories]);

  const topTiles = stats.categories.filter((c) => c.tokens > 0).slice(0, 4);
  const sessionRows = stats.categories.filter((c) => c.id !== 'system');
  const setupRow = stats.categories.find((c) => c.id === 'system');

  function downloadJson() {
    const blob = new Blob([JSON.stringify(stats.rawPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gateloom-context-${run?.id ?? 'session'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="ctx-panel">
      {/* Top meter row */}
      <div className="ctx-head">
        <div className="ctx-meter">
          <ContextRing pct={stats.pct} size={18} />
          <strong>{stats.pct.toFixed(stats.pct < 1 ? 1 : 0)}%</strong>
          <span className="ctx-dim">· {formatTokens(stats.used)} / {formatTokens(stats.budget)} est.</span>
        </div>
        <div className="ctx-head-actions">
          <button
            className={`ctx-text-btn ${showRaw ? 'ctx-text-btn-active' : ''}`}
            onClick={() => setShowRaw((v) => !v)}
          >
            Raw
          </button>
          <button className="ctx-icon-btn" onClick={downloadJson} title="Download context JSON" aria-label="Download context JSON">
            <Download size={13} />
          </button>
        </div>
      </div>

      {/* Segmented stacked bar */}
      <div className="ctx-stack-bar">
        {stats.categories.filter((c) => c.tokens > 0).map((c) => (
          <button
            key={c.id}
            className="ctx-stack-seg"
            style={{
              width: `${Math.max(1.5, c.pct)}%`,
              background: c.color,
              opacity: selected && selected !== c.id ? 0.25 : 0.9,
            }}
            title={`${c.label}: ${formatTokens(c.tokens)} (${c.pct.toFixed(1)}%)`}
            onClick={() => setSelected((prev) => (prev === c.id ? null : c.id))}
          />
        ))}
      </div>

      {showRaw ? (
        <pre className="ctx-raw">{JSON.stringify(stats.rawPayload, null, 2)}</pre>
      ) : (
        <>
          {/* Treemap tiles */}
          <div className="ctx-section-label">Context used {selected && <button className="ctx-reset" onClick={() => setSelected(null)}>clear filter</button>}</div>
          <div className="ctx-treemap">
            {topTiles.map((c) => (
              <button
                key={c.id}
                className={`ctx-tile ${selected === c.id ? 'ctx-tile-active' : ''}`}
                style={{
                  flexGrow: Math.max(1, Math.round(c.pct)),
                  borderColor: selected === c.id ? c.color : `${c.color}44`,
                  background: `linear-gradient(160deg, ${c.color}1e, rgba(17,17,19,0.92))`,
                }}
                onClick={() => setSelected((prev) => (prev === c.id ? null : c.id))}
              >
                <div className="ctx-tile-top">
                  <span className="ctx-tile-icon" style={{ color: c.color }}><CategoryIcon id={c.id} /></span>
                  <span className="ctx-tile-label">{c.label}</span>
                </div>
                <div className="ctx-tile-bottom">
                  <strong>{c.pct < 1 ? '<1%' : `${Math.round(c.pct)}%`}</strong>
                  <span>{formatTokens(c.tokens)}</span>
                </div>
              </button>
            ))}
          </div>

          {/* Added over time bars */}
          <div className="ctx-section-label">
            <span>Added over time</span>
            <span className="ctx-dim">{stats.timeline.length} step(s)</span>
          </div>
          <div className="ctx-bars" aria-label="Tokens added over time">
            {stats.timeline.map((pt) => {
              const hPct = Math.max(10, Math.round((pt.tokens / maxBar) * 100));
              const color = colorMap.get(pt.category) ?? '#64748b';
              const active = !selected || selected === pt.category;
              return (
                <button
                  key={pt.step}
                  type="button"
                  className="ctx-bar-col"
                  title={`#${pt.step} ${pt.label} (~${formatTokens(pt.tokens)} est.)`}
                  onClick={() => setSelected((prev) => (prev === pt.category ? null : pt.category))}
                >
                  <span
                    className="ctx-bar-fill"
                    style={{
                      height: `${hPct}%`,
                      background: selected === pt.category ? '#f8fafc' : color,
                      opacity: active ? 0.9 : 0.2,
                    }}
                  />
                </button>
              );
            })}
          </div>

          {/* Session rows */}
          <div className="ctx-section-label">
            <span>Session</span>
            <span className="ctx-dim">{formatTokens(stats.used - (setupRow?.tokens ?? 0))}</span>
          </div>
          <div className="ctx-rows">
            {sessionRows.map((c) => {
              const active = !selected || selected === c.id;
              return (
                <button
                  key={c.id}
                  className={`ctx-row ${selected === c.id ? 'ctx-row-active' : ''}`}
                  style={{ opacity: active ? 1 : 0.42 }}
                  onClick={() => setSelected((prev) => (prev === c.id ? null : c.id))}
                >
                  <span className="ctx-row-icon" style={{ color: c.color }}><CategoryIcon id={c.id} /></span>
                  <span className="ctx-row-name">{c.label}</span>
                  <span className="ctx-row-detail">{c.detail}</span>
                  <span className="ctx-row-track">
                    <span className="ctx-row-fill" style={{ width: `${Math.max(2, Math.min(100, c.pct))}%`, background: c.color }} />
                  </span>
                  <code className="ctx-row-tok">{formatTokens(c.tokens)}</code>
                  <span className="ctx-row-pct">{c.pct < 1 && c.tokens > 0 ? '<1%' : `${Math.round(c.pct)}%`}</span>
                </button>
              );
            })}
          </div>

          {setupRow && (
            <>
              <div className="ctx-section-label">
                <span>Setup &amp; rules</span>
                <span className="ctx-dim">{formatTokens(setupRow.tokens)}</span>
              </div>
              <div className="ctx-rows">
                <button
                  className={`ctx-row ${selected === 'system' ? 'ctx-row-active' : ''}`}
                  onClick={() => setSelected((prev) => (prev === 'system' ? null : 'system'))}
                >
                  <span className="ctx-row-icon" style={{ color: setupRow.color }}><Layers size={13} /></span>
                  <span className="ctx-row-name">{setupRow.label}</span>
                  <span className="ctx-row-detail">{setupRow.detail}</span>
                  <span className="ctx-row-track">
                    <span className="ctx-row-fill" style={{ width: `${Math.max(2, Math.min(100, setupRow.pct))}%`, background: setupRow.color }} />
                  </span>
                  <code className="ctx-row-tok">{formatTokens(setupRow.tokens)}</code>
                  <span className="ctx-row-pct">{setupRow.pct < 1 ? '<1%' : `${Math.round(setupRow.pct)}%`}</span>
                </button>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
