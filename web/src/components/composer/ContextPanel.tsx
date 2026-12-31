import { useEffect, useMemo, useState } from 'react';
import { Download, MessageSquare, ScrollText, Settings2, Wrench } from 'lucide-react';
import type { ComposerContextState } from '../../api/apiTypes.ts';
import {
  computeContextStats,
  formatPct,
  formatTokens,
  layoutSquarifiedTreemap,
  type ContextCategoryId,
  type ContextToolMeta,
} from '../../lib/contextStats.ts';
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

type TimelineMode = 'requests' | 'usage';

function CategoryIcon({ id }: { id: ContextCategoryId }) {
  if (id === 'system') return <Settings2 size={13} />;
  if (id === 'messages') return <MessageSquare size={13} />;
  if (id === 'tools') return <Wrench size={13} />;
  if (id === 'tool_outputs') return <ScrollText size={13} />;
  return <ScrollText size={13} />;
}

export function ContextRing({ pct, size = 16 }: { pct: number; size?: number }) {
  const r = (size - 3) / 2;
  const circ = 2 * Math.PI * r;
  const dash = circ * (Math.max(0, Math.min(100, pct)) / 100);
  const color = pct >= 100 ? '#f87171' : pct >= 78 ? '#fbbf24' : '#4ade80';
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="ctx-ring" aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={2.2} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={2.2}
        strokeDasharray={`${dash} ${circ}`}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  );
}

export function ContextPanel({
  context,
  messageCount = 0,
  messageChars = 0,
}: {
  context: ComposerContextState;
  messageCount?: number;
  messageChars?: number;
}) {
  const [selected, setSelected] = useState<ContextCategoryId | null>(null);
  const [hovered, setHovered] = useState<ContextCategoryId | null>(null);
  const [hoveredBar, setHoveredBar] = useState<number | null>(null);
  const [timelineMode, setTimelineMode] = useState<TimelineMode>('requests');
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

  const snapshots = useMemo(
    () => context.snapshots.filter((snapshot) => !snapshot.sessionId || snapshot.sessionId === context.sessionId),
    [context.sessionId, context.snapshots],
  );
  const stats = useMemo(
    () => computeContextStats(messageCount, messageChars, {
      sessionId: context.sessionId,
      model: context.model,
      modelContextWindowTokens: context.modelContextWindowTokens,
      toolMeta,
      snapshots,
    }),
    [context.model, context.modelContextWindowTokens, messageCount, messageChars, snapshots, toolMeta],
  );
  const activeId = hovered ?? selected;
  const treemapBoxes = useMemo(
    () => layoutSquarifiedTreemap(stats.categories),
    [stats.categories],
  );
  const colorMap = useMemo(() => new Map(stats.categories.map((category) => [category.id, category.color])), [stats.categories]);
  const hoveredCat = hovered ? stats.categories.find((category) => category.id === hovered) ?? null : null;
  const hoveredPoint = hoveredBar !== null ? stats.timeline[hoveredBar - 1] ?? null : null;
  const threshold = stats.snapshot?.compactionThresholdTokens ?? Math.floor(stats.budget * 0.78);
  const thresholdPct = Math.max(0, Math.min(100, (threshold / Math.max(1, stats.budget)) * 100));
  const usage = stats.usage;

  function toggle(id: ContextCategoryId) {
    setSelected((prev) => (prev === id ? null : id));
  }

  function downloadJson() {
    const blob = new Blob([JSON.stringify(stats.rawPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gateloom-context-${context.sessionId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const renderLedgerRow = (category: (typeof stats.categories)[number]) => {
    const isLit = !activeId || activeId === category.id;
    const isSelected = selected === category.id;
    return (
      <button
        key={category.id}
        type="button"
        className={`ctx-row ${isSelected ? 'ctx-row-active' : ''}`}
        style={{ opacity: isLit ? 1 : 0.36 }}
        onMouseEnter={() => setHovered(category.id)}
        onMouseLeave={() => setHovered(null)}
        onClick={() => toggle(category.id)}
      >
        <span className="ctx-row-icon" style={{ color: category.color }}><CategoryIcon id={category.id} /></span>
        <span className="ctx-row-name">{category.label}</span>
        <span className="ctx-row-detail">{category.detail}</span>
        <span className="ctx-row-track">
          <span className="ctx-row-fill" style={{ width: `${category.pct}%`, background: activeId === category.id ? '#f8fafc' : category.color }} />
        </span>
        <code className="ctx-row-tok">{formatTokens(category.tokens)}</code>
        <span className="ctx-row-pct">{formatPct(category.pct)}</span>
      </button>
    );
  };

  const stateLabel = stats.isMeasured ? 'provider measured' : 'estimate';
  const displayedPct = stats.pct > 100 ? `${Math.round(stats.pct)}%` : formatPct(stats.pct);

  return (
    <div className="ctx-panel">
      <div className="ctx-head">
        <div className="ctx-meter">
          <ContextRing pct={stats.pct} size={18} />
          <strong>{displayedPct}</strong>
          <span className="ctx-dim">· {stats.isMeasured ? '' : '~'}{formatTokens(stats.used)} / {formatTokens(stats.budget)} · {stateLabel}</span>
        </div>
        <div className="ctx-head-actions">
          <button type="button" className={`ctx-text-btn ${showRaw ? 'ctx-text-btn-active' : ''}`} onClick={() => setShowRaw((v) => !v)}>
            Raw
          </button>
          <button type="button" className="ctx-icon-btn" onClick={downloadJson} title="Download context JSON" aria-label="Download context JSON">
            <Download size={13} />
          </button>
        </div>
      </div>

      <div className="ctx-budget-track" role="img" aria-label={`Prompt uses ${formatPct(stats.pct)} of the ${formatTokens(stats.budget)} token model window`}>
        <span className={`ctx-budget-fill ${stats.pct >= 100 ? 'ctx-budget-over' : ''}`} style={{ width: `${Math.min(100, Math.max(0, stats.pct))}%` }} />
        <span className="ctx-budget-threshold" style={{ left: `${thresholdPct}%` }} title={`Automatic compaction target: ${formatTokens(threshold)} tokens`} />
      </div>
      <div className="ctx-model-line" title={`${context.modelContextWindowSource === 'model catalog' ? 'model estimate' : context.modelContextWindowSource} · ${context.model || 'no active model'}`}>
        <span>{context.model || 'No active model'}</span>
        <span>{context.modelContextWindowSource === 'model catalog' ? 'model estimate' : context.modelContextWindowSource}</span>
      </div>

      {context.compaction && (
        <div className={`ctx-compaction ctx-compaction-${context.compaction.status}`} role="status">
          <strong>{context.compaction.status === 'running' ? 'Compaction running' : context.compaction.status === 'completed' ? 'Compaction complete' : 'Compaction failed'}</strong>
          <span>
            {context.compaction.beforeTokens !== undefined ? `${formatTokens(context.compaction.beforeTokens)} tokens` : context.compaction.reason}
            {context.compaction.afterTokens !== undefined ? ` → ${formatTokens(context.compaction.afterTokens)}` : ''}
            {context.compaction.error ? ` · ${context.compaction.error}` : ''}
          </span>
        </div>
      )}

      {showRaw ? (
        <pre className="ctx-raw">{JSON.stringify(stats.rawPayload, null, 2)}</pre>
      ) : (
        <>
          <div className="ctx-section-label">
            <span>Estimated prompt composition</span>
            <span className="ctx-dim">{formatTokens(stats.estimatedUsed)}</span>
          </div>
          <div className="ctx-treemap-tray" onMouseLeave={() => setHovered(null)}>
            {treemapBoxes.map((box) => {
              const isBig = box.w >= 20 && box.h >= 46;
              const isCompact = !isBig && box.w >= 11 && box.h >= 34;
              const isSelected = selected === box.id;
              const isLit = !activeId || activeId === box.id;
              return (
                <button
                  key={box.id}
                  type="button"
                  className={`ctx-tmap-tile ${isSelected ? 'ctx-tmap-tile-active' : ''}`}
                  style={{ left: `${box.x}%`, top: `${box.y}%`, width: `${box.w}%`, height: `${box.h}%`, opacity: isLit ? 1 : 0.3 }}
                  title={`${box.label} · ${formatTokens(box.tokens)} (${formatPct(box.pct)}) · estimated`}
                  onMouseEnter={() => setHovered(box.id)}
                  onClick={() => toggle(box.id)}
                >
                  <span className="ctx-tmap-inner" style={{ borderColor: isSelected || hovered === box.id ? box.color : `${box.color}42`, background: `linear-gradient(160deg, ${box.color}20, rgba(16,17,20,0.92))` }}>
                    {isBig ? (
                      <>
                        <span className="ctx-tile-top"><span className="ctx-tile-icon" style={{ color: box.color }}><CategoryIcon id={box.id} /></span><span className="ctx-tile-label">{box.label}</span></span>
                        <span className="ctx-tile-bottom"><strong>{formatPct(box.pct)}</strong><span>{formatTokens(box.tokens)}</span></span>
                      </>
                    ) : isCompact ? (
                      <span className="ctx-tmap-center" style={{ color: box.color }}><CategoryIcon id={box.id} /></span>
                    ) : (
                      <span className="ctx-tmap-dot" style={{ background: box.color }} />
                    )}
                  </span>
                </button>
              );
            })}
            {hoveredCat && <div className="ctx-tmap-tooltip" role="tooltip"><strong style={{ color: hoveredCat.color }}>{hoveredCat.label}</strong><span> · {formatTokens(hoveredCat.tokens)} estimated</span></div>}
          </div>

          <div className="ctx-section-label">
            <span>{timelineMode === 'requests' ? 'Prompt size per model request' : 'Current agent turn usage'}</span>
            <div className="ctx-mode-tabs" role="tablist" aria-label="Context view">
              {(['requests', 'usage'] as const).map((mode) => (
                <button key={mode} type="button" role="tab" aria-selected={timelineMode === mode} className={`ctx-mode-btn ${timelineMode === mode ? 'ctx-mode-btn-active' : ''}`} onClick={() => setTimelineMode(mode)}>
                  {mode === 'requests' ? 'Requests' : 'Usage'}
                </button>
              ))}
            </div>
          </div>
          <div className="ctx-bars-wrap">
            {timelineMode === 'usage' ? (
              usage ? (
                <div className="ctx-usage-grid">
                  <span><strong>{formatTokens(usage.promptTokens)}</strong> input</span>
                  <span><strong>{formatTokens(usage.completionTokens)}</strong> output</span>
                  {usage.reasoningTokens > 0 && <span><strong>{formatTokens(usage.reasoningTokens)}</strong> reasoning</span>}
                  <span><strong>{formatTokens(usage.totalTokens)}</strong> total</span>
                  <span><strong>{usage.steps}</strong> requests</span>
                </div>
              ) : (
                <div className="ctx-cache-empty">Provider usage appears after the active session makes a live model request.</div>
              )
            ) : (
              <div className="ctx-bars" aria-label="Prompt tokens by model request">
                {stats.timeline.map((point) => {
                  const isLit = !activeId || activeId === point.category;
                  const isBarHover = hoveredBar === point.step;
                  return (
                    <button
                      key={`${point.label}:${point.step}`}
                      type="button"
                      className="ctx-bar-col"
                      title={`${point.model || 'Selected model'} · ${formatTokens(point.tokens)} prompt tokens · ${formatPct(point.pct)} window · ${point.measured ? 'provider measured' : 'estimated'}`}
                      onMouseEnter={() => { setHoveredBar(point.step); setHovered(point.category); }}
                      onMouseLeave={() => { setHoveredBar(null); setHovered(null); }}
                      onClick={() => toggle(point.category)}
                    >
                      <span className="ctx-bar-fill" style={{ height: `${Math.max(5, Math.min(100, point.pct))}%`, background: isBarHover || activeId === point.category ? '#f8fafc' : colorMap.get(point.category) ?? '#64748b', opacity: isLit ? 0.92 : 0.18 }} />
                    </button>
                  );
                })}
              </div>
            )}
            <div className="ctx-bars-foot">
              <span>{stats.timeline.length} request{stats.timeline.length === 1 ? '' : 's'} tracked</span>
              <span>{hoveredPoint ? `#${hoveredPoint.step} · ${formatTokens(hoveredPoint.tokens)}${hoveredPoint.measured ? ' measured' : ' est.'}` : `${formatTokens(threshold)} compaction target`}</span>
              <span>{stats.snapshot?.requestId ?? 'draft'}</span>
            </div>
          </div>

          <div className="ctx-section-label">
            <span>Latest request · estimated breakdown</span>
            <span className="ctx-dim">{stats.snapshot?.requestId ?? 'draft'}</span>
          </div>
          <div className="ctx-rows">{stats.categories.map(renderLedgerRow)}</div>
        </>
      )}
    </div>
  );
}
