import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronUp,
  HelpCircle,
  Layers,
  Maximize2,
  Minimize2,
  TerminalSquare,
  Trash2,
} from 'lucide-react';
import { postComposer, type ScanRun } from '../../api/api.ts';
import type { ComposerMsg } from '../composer/ComposerMessage.tsx';
import type { LlmOverride } from '../../lib/settings.ts';
import { TrajectoryView } from './TrajectoryView.tsx';
import './bottomDock.css';
import './bottomDockPanels.css';
export type DockTab = 'terminal' | 'actions' | 'trace';
interface TermLine {
  kind: 'sys' | 'cmd' | 'out' | 'err';
  text: string;
}
interface BottomDockProps {
  run: ScanRun | null;
  composerMessages?: ComposerMsg[];
  llmOverride?: LlmOverride;
  onRunLoaded: (run: ScanRun) => void;
  onRefreshHistory: () => void;
}
const DEFAULT_HEIGHT = 228;
const MIN_HEIGHT = 120;
function getMaxHeight(): number {
  if (typeof window === 'undefined') return 820;
  return Math.max(540, window.innerHeight - 92);
}
export function BottomDock({
  run,
  composerMessages = [],
  llmOverride,
  onRunLoaded,
  onRefreshHistory,
}: BottomDockProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<DockTab>('terminal');
  const [height, setHeight] = useState<number>(() => {
    const saved = Number(localStorage.getItem('gateloom-dock-height'));
    return Number.isFinite(saved) && saved >= MIN_HEIGHT ? Math.min(getMaxHeight(), saved) : DEFAULT_HEIGHT;
  });
  const [resizing, setResizing] = useState(false);
  const [cmdInput, setCmdInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<TermLine[]>([
    { kind: 'sys', text: 'Gateloom app console ready — type "help", "doctor", "history", "explain CF-001", or "scan <url>"' },
  ]);
  const dragRef = useRef<{ startY: number; startHeight: number } | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [lines, open, tab]);
  useEffect(() => {
    function onPointerMove(e: PointerEvent) {
      if (!dragRef.current) return;
      const delta = dragRef.current.startY - e.clientY;
      const next = Math.max(MIN_HEIGHT, Math.min(getMaxHeight(), Math.round(dragRef.current.startHeight + delta)));
      setHeight(next);
      try {
        localStorage.setItem('gateloom-dock-height', String(next));
      } catch {
        // ignore storage errors
      }
    }
    function onPointerUp() {
      if (!dragRef.current) return;
      dragRef.current = null;
      setResizing(false);
    }
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, []);
  function startResize(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    dragRef.current = { startY: e.clientY, startHeight: height };
    setResizing(true);
  }
  function selectTab(next: DockTab) {
    if (open && tab === next) {
      setOpen(false);
    } else {
      setTab(next);
      setOpen(true);
    }
  }
  async function runCommand(raw?: string) {
    const cmd = (raw ?? cmdInput).trim();
    if (!cmd || busy) return;
    setCmdInput('');
    if (cmd.toLowerCase() === 'clear') {
      setLines([{ kind: 'sys', text: 'Console cleared.' }]);
      return;
    }
    setLines((l) => [...l, { kind: 'cmd', text: `$ ${cmd}` }]);
    setBusy(true);
    try {
      const token = sessionStorage.getItem('gateloom-github-token') ?? undefined;
      const res = await postComposer(cmd, { githubToken: token, llm: llmOverride });
      setLines((l) => [...l, { kind: 'out', text: res.reply }]);
      if (res.scan) {
        onRunLoaded(res.scan);
        setLines((l) => [
          ...l,
          { kind: 'sys', text: `Loaded scan ${res.scan!.id} (${res.scan!.summary.totalFindings} findings, ${res.scan!.summary.fixedVerified} fixed)` },
        ]);
      }
      onRefreshHistory();
    } catch (e) {
      setLines((l) => [...l, { kind: 'err', text: e instanceof Error ? e.message : 'Command failed' }]);
    } finally {
      setBusy(false);
    }
  }
  const isMaximized = height >= getMaxHeight() - 24;
  function toggleMaximize() {
    const next = isMaximized ? DEFAULT_HEIGHT : getMaxHeight();
    setOpen(true);
    setHeight(next);
    try {
      localStorage.setItem('gateloom-dock-height', String(next));
    } catch {
      // ignore
    }
  }
  const composerTraceRows = composerMessages
    .filter((m) => m.role === 'assistant')
    .flatMap((m, mIdx) => {
      const mainId = m.agentId ?? m.id ?? `composer-${mIdx + 1}`;
      const rows: Array<{ key: string; seq: string; stage: string; msg: string; hash: string }> = [
        {
          key: `cm-main-${mainId}`,
          seq: `A${mIdx + 1}`,
          stage: 'composer/main',
          msg: `${mainId}${m.meta ? ` · ${m.meta}` : ''}${m.usage ? ` · ${m.usage.totalTokens} tok` : ''}`,
          hash: m.sessionId ?? mainId,
        },
      ];
      for (const p of m.parts ?? []) {
        if (p.type === 'subagent') {
          const sa = p.subagent;
          rows.push({
            key: `cm-sub-${sa.subagentId}`,
            seq: 'SUB',
            stage: `subagent/${sa.status}`,
            msg: `${sa.role} (${sa.subagentId} ← ${sa.parentAgentId ?? mainId})${sa.summary ? ` · ${sa.summary}` : ''}`,
            hash: sa.subagentId,
          });
          for (const t of sa.toolCalls) {
            rows.push({
              key: `cm-subtool-${sa.subagentId}-${t.call.id ?? t.call.name}`,
              seq: 'TL',
              stage: t.call.ok ? 'tool/ok' : 'tool/err',
              msg: `${sa.role} → ${t.call.name} (${t.call.durationMs}ms)${t.call.summary ? ` · ${t.call.summary}` : ''}`,
              hash: t.call.id ?? t.call.name,
            });
          }
        } else if (p.type === 'tool') {
          rows.push({
            key: `cm-tool-${mainId}-${p.call.id ?? p.call.name}`,
            seq: 'TL',
            stage: p.call.ok ? 'tool/ok' : 'tool/err',
            msg: `${mainId} → ${p.call.name} (${p.call.durationMs}ms)${p.call.summary ? ` · ${p.call.summary}` : ''}`,
            hash: p.call.id ?? p.call.name,
          });
        }
      }
      return rows;
    });
  const actionCount = (run ? run.patchAttempts.length + (run.agents?.length ?? 0) : 0) + composerTraceRows.length;
  const traceCount = (run ? run.auditTrail.length : 0) + composerTraceRows.length;
  return (
    <section
      className={`bd-wrap ${open ? 'bd-open' : 'bd-closed'} ${resizing ? 'bd-resizing' : ''}`}
      aria-label="Bottom diagnostics dock"
    >
      {open && (
        <div
          className="bd-resize-handle"
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize bottom panel"
          title="Drag to resize · Double-click to reset height"
          onPointerDown={startResize}
          onDoubleClick={() => {
            setHeight(DEFAULT_HEIGHT);
            try {
              localStorage.setItem('gateloom-dock-height', String(DEFAULT_HEIGHT));
            } catch {
              // ignore
            }
          }}
        />
      )}
      <div className="bd-panel">
        <div className="bd-bar" role="tablist" aria-label="Console and trace tabs">
          <div className="bd-tabs">
            <button
              role="tab"
              aria-selected={open && tab === 'terminal'}
              className={`bd-tab ${open && tab === 'terminal' ? 'bd-tab-active-green' : ''}`}
              onClick={() => selectTab('terminal')}
            >
              <TerminalSquare size={14} /> Terminal
            </button>
            <button
              role="tab"
              aria-selected={open && tab === 'actions'}
              className={`bd-tab ${open && tab === 'actions' ? 'bd-tab-active' : ''}`}
              onClick={() => selectTab('actions')}
            >
              <Activity size={14} /> Trajectory <span className="bd-count">{actionCount + traceCount}</span>
            </button>
            <button
              role="tab"
              aria-selected={open && tab === 'trace'}
              className={`bd-tab ${open && tab === 'trace' ? 'bd-tab-active' : ''}`}
              onClick={() => selectTab('trace')}
            >
              <Layers size={14} /> Trace <span className="bd-count">{traceCount}</span>
            </button>
          </div>
          <div className="bd-right">
            <span className="bd-hint">TERMINAL · APP COMMANDS</span>
            <button
              className="bd-icon-btn"
              title="Show command help"
              aria-label="Show command help"
              onClick={() => {
                setTab('terminal');
                setOpen(true);
                void runCommand('help');
              }}
            >
              <HelpCircle size={14} />
            </button>
            <button
              className="bd-icon-btn"
              title="Clear console"
              aria-label="Clear console"
              onClick={() => setLines([{ kind: 'sys', text: 'Console cleared.' }])}
            >
              <Trash2 size={14} />
            </button>
            <button
              className={`bd-icon-btn bd-max-btn ${isMaximized ? 'is-max' : ''}`}
              title={isMaximized ? 'Restore height' : 'Maximize height'}
              aria-label={isMaximized ? 'Restore height' : 'Maximize height'}
              onClick={toggleMaximize}
            >
              {isMaximized ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
            <button
              className={`bd-icon-btn bd-chevron-btn ${open ? 'is-open' : ''}`}
              title={open ? 'Collapse panel' : 'Expand panel'}
              aria-label={open ? 'Collapse panel' : 'Expand panel'}
              onClick={() => setOpen((v) => !v)}
            >
              <ChevronUp size={15} className="bd-chevron-icon" />
            </button>
          </div>
        </div>
        <div
          className="bd-body"
          style={{ height: open ? height : 0 }}
          aria-hidden={!open}
        >
            {tab === 'terminal' && (
              <div className="bd-term">
                <div className="bd-term-output" role="log" aria-label="Gateloom terminal output">
                  {lines.map((l, i) => (
                    <div key={i} className={`bd-line bd-line-${l.kind}`}>
                      {l.text}
                    </div>
                  ))}
                  {busy && <div className="bd-line bd-line-sys">running…</div>}
                  <div ref={endRef} />
                </div>
                <form
                  className="bd-term-input"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runCommand();
                  }}
                >
                  <span className="bd-prompt">&gt;</span>
                  <input
                    type="text"
                    value={cmdInput}
                    onChange={(e) => setCmdInput(e.target.value)}
                    placeholder='Type a GateLoom command (help, doctor, history, explain CF-001, scan <url>, clear)'
                    aria-label="Terminal command input"
                    disabled={busy}
                  />
                </form>
              </div>
            )}
            {tab === 'actions' && <TrajectoryView run={run} composerMessages={composerMessages} />}
            {tab === 'trace' && (
              <div className="bd-scroll">
                {!run && composerTraceRows.length === 0 ? (
                  <p className="bd-empty">No trace yet. Every scan emits a SHA-256 hash-chained audit trace and Composer emits live agent/subagent traces.</p>
                ) : (
                  <>
                    {composerTraceRows.map((row) => (
                      <div key={row.key} className="bd-row">
                        <code className="bd-seq">{row.seq}</code>
                        <span className="bd-pill bd-pill-blue">{row.stage}</span>
                        <span className="bd-row-main">{row.msg}</span>
                        <code className="bd-hash" title={row.hash}>{row.hash.slice(0, 14)}</code>
                      </div>
                    ))}
                    {run?.auditTrail.map((ev) => (
                      <div key={ev.seq} className="bd-row">
                        <code className="bd-seq">#{ev.seq}</code>
                        <span className="bd-pill bd-pill-blue">{ev.stage}</span>
                        <span className="bd-row-main">{ev.message}</span>
                        <code className="bd-hash" title={ev.hash}>{ev.hash.slice(0, 12)}…</code>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>
      </div>
    </section>
  );
}
