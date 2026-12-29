import { useEffect, useMemo, useState } from 'react';
import {
  Code2,
  Download,
  FileCode2,
  Layers,
  MessageSquare,
  ScrollText,
  Settings2,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import type { ScanRun } from '../api.ts';
import type { AgentUsage } from '../apiTypes.ts';
import {
  computeContextStats,
  formatPct,
  formatTokens,
  layoutSquarifiedTreemap,
  type ContextCategoryId,
  type ContextToolMeta,
} from '../contextStats.ts';
import './contextPanel.css';

let cachedToolMeta: ContextToolMeta | null = null;
let toolMetaPromise: Promise<ContextToolMeta | null> | null = null;

function loadToolMeta(): Promise<ContextToolMeta | null> {
  if (cachedToolMeta) return Promise.resolve(cachedToolMeta);
  if (toolMetaPromise) return toolMetaPromise;
  toolMetaPromise = fetch('/api/composer/tools', { credentials: 'include' })
    .then(async (res) => {
      if (!res.ok) return null;
      const body = (await res.json()) as { contextMeta?: ContextToolMeta };
      if (body.contextMeta && typeof body.contextMeta.toolCount === 'number') {
        cachedToolMeta = body.contextMeta;
        return body.contextMeta;
      }
      return null;
    })
    .catch(() => null);
  return toolMetaPromise;
}

type TimelineMode = 'added' | 'total' | 'cache';

function CategoryIcon({ id }: { id: ContextCategoryId }) {
  if (id === 'configs') return <FileCode2 size={13} />;
  if (id === 'findings') return <ShieldAlert size={13} />;
  if (id === 'diffs') return <Code2 size={13} />;
  if (id === 'audit') return <ScrollText size={13} />;
  if (id === 'messages') return <MessageSquare size={13} />;
  if (id === 'tools') return <Wrench size={13} />;
  if (id === 'rules') return <Layers size={13} />;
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
  model = null,
  liveUsage = null,
}: {
  run: ScanRun | null;
  messageCount?: number;
  messageChars?: number;
  model?: string | null;
  liveUsage?: AgentUsage | null;
}) {
  const [selected, setSelected] = useState<ContextCategoryId | null>(null);
  const [hovered, setHovered] = useState<ContextCategoryId | null>(null);
  const [hoveredBar, setHoveredBar] = useState<number | null>(null);
  const [timelineMode, setTimelineMode] = useState<TimelineMode>('added');
  const [showRaw, setShowRaw] = useState(false);
  const [toolMeta, setToolMeta] = useState<ContextToolMeta | null>(cachedToolMeta);

  useEffect(() => {
    if (toolMeta) return;
    let active = true;
    void loadToolMeta().then((meta) => {
      if (active && meta) setToolMeta(meta);
    });
    return () => {
      active = false;
    };
  }, [toolMeta]);

  const stats = useMemo(
    () => computeContextStats(run, messageCount, messageChars, { model, toolMeta, liveUsage }),
    [run, messageCount, messageChars, model, toolMeta, liveUsage],
  );

  const activeId = hovered ?? selected;

  const treemapBoxes = useMemo(
    () => layoutSquarifiedTreemap(stats.categories.filter((c) => c.tokens > 0)),
    [stats.categories],
  );

  const maxAdded = useMemo(
    () => Math.max(1, ...stats.timeline.map((t) => t.tokens)),
    [stats.timeline],
  );
  const maxTotal = useMemo(
    () => Math.max(1, ...stats.timeline.map((t) => t.cumulative)),
    [stats.timeline],
  );

  const colorMap = useMemo(() => {
    const m = new Map<ContextCategoryId, string>();
    for (const c of stats.categories) m.set(c.id, c.color);
    return m;
  }, [stats.categories]);

  const sessionRows = stats.categories.filter((c) => c.section === 'session');
  const setupRows = stats.categories.filter((c) => c.section === 'setup');
  const hoveredCat = hovered ? stats.categories.find((c) => c.id === hovered) ?? null : null;
  const hoveredPoint = hoveredBar !== null ? stats.timeline.find((p) => p.step === hoveredBar) ?? null : null;

  function toggle(id: ContextCategoryId) {
    setSelected((prev) => (prev === id ? null : id));
  }

  function downloadJson() {
    const blob = new Blob([JSON.stringify(stats.rawPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gateloom-context-${run?.id ?? 'session'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const renderLedgerRow = (c: (typeof stats.categories)[number]) => {
    const isLit = !activeId || activeId === c.id;
    const isSelected = selected === c.id;
    return (
      <button
        key={c.id}
        type="button"
        className={`ctx-row ${isSelected ? 'ctx-row-active' : ''}`}
        style={{ opacity: isLit ? 1 : 0.36 }}
        onMouseEnter={() => setHovered(c.id)}
        onMouseLeave={() => setHovered(null)}
        onClick={() => toggle(c.id)}
      >
        <span className="ctx-row-icon" style={{ color: c.color }}><CategoryIcon id={c.id} /></span>
        <span className="ctx-row-name">{c.label}</span>
        <span className="ctx-row-detail">{c.detail}</span>
        <span className="ctx-row-track">
          <span
            className="ctx-row-fill"
            style={{
              width: `${c.tokens > 0 ? Math.max(2, Math.min(100, c.pct)) : 0}%`,
              background: activeId === c.id ? '#f8fafc' : c.color,
            }}
          />
        </span>
        <code className="ctx-row-tok">{formatTokens(c.tokens)}</code>
        <span className="ctx-row-pct">{formatPct(c.pct)}</span>
      </button>
    );
  };

  return (
    <div className="ctx-panel">
      {/* Top meter row */}
      <div className="ctx-head">
        <div className="ctx-meter">
          <ContextRing pct={stats.pct} size={18} />
          <strong>{stats.pct.toFixed(stats.pct < 1 ? 1 : 0)}%</strong>
          <span className="ctx-dim">
            · {formatTokens(stats.used)} / {formatTokens(stats.budget)} {stats.isLiveUsage ? 'live' : 'est.'}
          </span>
        </div>
        <div className="ctx-head-actions">
          <button
            type="button"
            className={`ctx-text-btn ${showRaw ? 'ctx-text-btn-active' : ''}`}
            onClick={() => setShowRaw((v) => !v)}
          >
            Raw
          </button>
          <button
            type="button"
            className="ctx-icon-btn"
            onClick={downloadJson}
            title="Download context JSON"
            aria-label="Download context JSON"
          >
            <Download size={13} />
          </button>
        </div>
      </div>

      {/* Segmented stacked bar */}
      <div className="ctx-stack-bar" role="img" aria-label="Context token distribution bar">
        {stats.categories
          .filter((c) => c.tokens > 0)
          .map((c) => (
            <button
              key={c.id}
              type="button"
              className="ctx-stack-seg"
              style={{
                width: `${Math.max(1.2, c.pct)}%`,
                background: activeId === c.id ? '#f8fafc' : c.color,
                opacity: activeId && activeId !== c.id ? 0.22 : 0.92,
              }}
              title={`${c.label} · ${formatTokens(c.tokens)} (${formatPct(c.pct)}) · click to filter`}
              onMouseEnter={() => setHovered(c.id)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => toggle(c.id)}
            />
          ))}
      </div>

      {showRaw ? (
        <pre className="ctx-raw">{JSON.stringify(stats.rawPayload, null, 2)}</pre>
      ) : (
        <>
          {/* OpenCode-style 2D Squarified Treemap */}
          <div className="ctx-section-label">
            <span>Context used</span>
            {selected && (
              <button type="button" className="ctx-reset" onClick={() => setSelected(null)}>
                clear filter
              </button>
            )}
          </div>
          <div className="ctx-treemap-tray" onMouseLeave={() => setHovered(null)}>
            {treemapBoxes.map((b) => {
              const isBig = b.w >= 20 && b.h >= 46;
              const isCompact = !isBig && b.w >= 11 && b.h >= 34;
              const isSelected = selected === b.id;
              const isLit = !activeId || activeId === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  className={`ctx-tmap-tile ${isSelected ? 'ctx-tmap-tile-active' : ''}`}
                  style={{
                    left: `${b.x}%`,
                    top: `${b.y}%`,
                    width: `${b.w}%`,
                    height: `${b.h}%`,
                    opacity: isLit ? 1 : 0.3,
                  }}
                  title={`${b.label} · ${formatTokens(b.tokens)} (${formatPct(b.pct)}) · click to filter`}
                  onMouseEnter={() => setHovered(b.id)}
                  onClick={() => toggle(b.id)}
                >
                  <span
                    className="ctx-tmap-inner"
                    style={{
                      borderColor: isSelected || hovered === b.id ? b.color : `${b.color}42`,
                      background: `linear-gradient(160deg, ${b.color}20, rgba(16,17,20,0.92))`,
                    }}
                  >
                    {isBig ? (
                      <>
                        <span className="ctx-tile-top">
                          <span className="ctx-tile-icon" style={{ color: b.color }}><CategoryIcon id={b.id} /></span>
                          <span className="ctx-tile-label">{b.label}</span>
                        </span>
                        <span className="ctx-tile-bottom">
                          <strong>{formatPct(b.pct)}</strong>
                          <span>{formatTokens(b.tokens)}</span>
                        </span>
                      </>
                    ) : isCompact ? (
                      <span className="ctx-tmap-center" style={{ color: b.color }}><CategoryIcon id={b.id} /></span>
                    ) : (
                      <span className="ctx-tmap-dot" style={{ background: b.color }} />
                    )}
                  </span>
                </button>
              );
            })}
            {hoveredCat && (
              <div className="ctx-tmap-tooltip" role="tooltip">
                <strong style={{ color: hoveredCat.color }}>{hoveredCat.label}</strong>
                <span> · {formatTokens(hoveredCat.tokens)} ({formatPct(hoveredCat.pct)}) · click to filter</span>
              </div>
            )}
          </div>

          {/* Added over time timeline with Added / Total / Cache tabs */}
          <div className="ctx-section-label">
            <span>Added over time</span>
            <div className="ctx-mode-tabs" role="tablist" aria-label="Timeline mode">
              {(['added', 'total', 'cache'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  role="tab"
                  aria-selected={timelineMode === mode}
                  className={`ctx-mode-btn ${timelineMode === mode ? 'ctx-mode-btn-active' : ''}`}
                  onClick={() => setTimelineMode(mode)}
                >
                  {mode === 'added' ? 'Added' : mode === 'total' ? 'Total' : 'Cache'}
                </button>
              ))}
            </div>
          </div>
          <div className="ctx-bars-wrap">
            {timelineMode === 'cache' ? (
              stats.liveUsage ? (
                <div className="ctx-cache-empty" style={{ display: 'flex', justifyContent: 'space-around', gap: 10 }}>
                  <span><strong>{formatTokens(stats.liveUsage.promptTokens)}</strong> prompt</span>
                  <span><strong>{formatTokens(stats.liveUsage.completionTokens)}</strong> output</span>
                  {stats.liveUsage.reasoningTokens > 0 && (
                    <span><strong>{formatTokens(stats.liveUsage.reasoningTokens)}</strong> reasoning</span>
                  )}
                  <span><strong>{formatTokens(stats.liveUsage.totalTokens)}</strong> total</span>
                  <span><strong>{stats.liveUsage.steps}</strong> steps</span>
                </div>
              ) : (
                <div className="ctx-cache-empty">
                  Provider usage metrics populate automatically during live LLM tool-calling runs.
                </div>
              )
            ) : (
              <div className="ctx-bars" aria-label={`Tokens ${timelineMode} over time`}>
                {stats.timeline.map((pt) => {
                  const val = timelineMode === 'total' ? pt.cumulative : pt.tokens;
                  const max = timelineMode === 'total' ? maxTotal : maxAdded;
                  const hPct = Math.max(8, Math.round((val / max) * 100));
                  const color = colorMap.get(pt.category) ?? '#64748b';
                  const isLit = !activeId || activeId === pt.category;
                  const isBarHover = hoveredBar === pt.step;
                  return (
                    <button
                      key={pt.step}
                      type="button"
                      className="ctx-bar-col"
                      title={`#${pt.step} ${pt.label} · +${formatTokens(pt.tokens)} (total ${formatTokens(pt.cumulative)})`}
                      onMouseEnter={() => {
                        setHoveredBar(pt.step);
                        setHovered(pt.category);
                      }}
                      onMouseLeave={() => {
                        setHoveredBar(null);
                        setHovered(null);
                      }}
                      onClick={() => toggle(pt.category)}
                    >
                      <span
                        className="ctx-bar-fill"
                        style={{
                          height: `${hPct}%`,
                          background: isBarHover || activeId === pt.category ? '#f8fafc' : color,
                          opacity: isLit ? 0.92 : 0.18,
                        }}
                      />
                    </button>
                  );
                })}
              </div>
            )}
            <div className="ctx-bars-foot">
              <span>#1 · {formatTokens(stats.firstCumulative)}</span>
              <span>
                {hoveredPoint
                  ? `#${hoveredPoint.step} · +${formatTokens(hoveredPoint.tokens)} (${hoveredPoint.label.slice(0, 22)})`
                  : `peak +${formatTokens(stats.peakStepTokens)}`}
              </span>
              <span>#{stats.timeline.length} · {formatTokens(stats.lastCumulative)}</span>
            </div>
          </div>

          {/* Session Ledger */}
          <div className="ctx-section-label">
            <span>Session</span>
            <span className="ctx-dim">{formatTokens(stats.sessionTokens)}</span>
          </div>
          <div className="ctx-rows">
            {sessionRows.map(renderLedgerRow)}
          </div>

          {/* Setup & rules Ledger */}
          <div className="ctx-section-label">
            <span>Setup &amp; rules</span>
            <span className="ctx-dim">{formatTokens(stats.setupTokens)}</span>
          </div>
          <div className="ctx-rows">
            {setupRows.map(renderLedgerRow)}
          </div>
        </>
      )}
    </div>
  );
}
