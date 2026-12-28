import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  History,
  Layers,
  Maximize2,
  Minimize2,
  TerminalSquare,
  Trash2,
} from 'lucide-react';
import { postComposer, type ScanListItem, type ScanRun } from '../api.ts';
import type { LlmOverride } from '../settings.ts';
import './bottomDock.css';

export type DockTab = 'terminal' | 'actions' | 'trace' | 'history';

interface TermLine {
  kind: 'sys' | 'cmd' | 'out' | 'err';
  text: string;
}

interface BottomDockProps {
  run: ScanRun | null;
  history: ScanListItem[];
  llmOverride?: LlmOverride;
  onRunLoaded: (run: ScanRun) => void;
  onOpenScan: (id: string) => void;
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
  history,
  llmOverride,
  onRunLoaded,
  onOpenScan,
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

  const actionCount = run ? run.patchAttempts.length + (run.agents?.length ?? 0) : 0;
  const traceCount = run ? run.auditTrail.length : 0;
  const historyCount = history.length;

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
              <Activity size={14} /> Action Log <span className="bd-count">{actionCount}</span>
            </button>
            <button
              role="tab"
              aria-selected={open && tab === 'trace'}
              className={`bd-tab ${open && tab === 'trace' ? 'bd-tab-active' : ''}`}
              onClick={() => selectTab('trace')}
            >
              <Layers size={14} /> Trace <span className="bd-count">{traceCount}</span>
            </button>
            <button
              role="tab"
              aria-selected={open && tab === 'history'}
              className={`bd-tab ${open && tab === 'history' ? 'bd-tab-active' : ''}`}
              onClick={() => selectTab('history')}
            >
              <History size={14} /> History <span className="bd-count">{historyCount}</span>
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
              className="bd-icon-btn"
              title={isMaximized ? 'Restore height' : 'Maximize height'}
              aria-label={isMaximized ? 'Restore height' : 'Maximize height'}
              onClick={toggleMaximize}
            >
              {isMaximized ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
            <button
              className="bd-icon-btn"
              title={open ? 'Collapse panel' : 'Expand panel'}
              aria-label={open ? 'Collapse panel' : 'Expand panel'}
              onClick={() => setOpen((v) => !v)}
            >
              {open ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
            </button>
          </div>
        </div>

        {open && (
          <div className="bd-body" style={{ height }}>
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

            {tab === 'actions' && (
              <div className="bd-scroll">
                {!run ? (
                  <p className="bd-empty">Run a scan to inspect agent trajectory and patch verification actions.</p>
                ) : (
                  <>
                    {(run.agents ?? []).map((a) => (
                      <div key={a.id} className="bd-row">
                        <span className="bd-pill bd-pill-blue">agent</span>
                        <span className={`bd-pill ${a.status === 'failed' ? 'bd-pill-red' : 'bd-pill-green'}`}>
                          {a.status}
                        </span>
                        <span className="bd-row-main"><strong>{a.name}</strong> — {a.summary}</span>
                        <code className="bd-meta">{a.durationMs ?? 0}ms</code>
                      </div>
                    ))}
                    {run.patchAttempts.map((p) => (
                      <div key={p.id} className="bd-row">
                        <span className="bd-pill bd-pill-dim">patch</span>
                        <span className={`bd-pill ${p.verificationStatus === 'passed' ? 'bd-pill-green' : 'bd-pill-amber'}`}>
                          {p.verificationStatus}
                        </span>
                        <span className="bd-row-main">
                          <code>{p.filePath}</code> ({p.targetedRuleIds.join(', ')}) — {p.summary}
                        </span>
                        <code className="bd-meta">{p.parseOk ? 'parse:ok' : 'parse:err'}</code>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}

            {tab === 'trace' && (
              <div className="bd-scroll">
                {!run ? (
                  <p className="bd-empty">No trace yet. Every scan emits a SHA-256 hash-chained audit trace.</p>
                ) : (
                  run.auditTrail.map((ev) => (
                    <div key={ev.seq} className="bd-row">
                      <code className="bd-seq">#{ev.seq}</code>
                      <span className="bd-pill bd-pill-blue">{ev.stage}</span>
                      <span className="bd-row-main">{ev.message}</span>
                      <code className="bd-hash" title={ev.hash}>{ev.hash.slice(0, 12)}…</code>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'history' && (
              <div className="bd-scroll">
                {history.length === 0 ? (
                  <p className="bd-empty">No scans stored yet.</p>
                ) : (
                  history.map((s) => (
                    <button key={s.id} className="bd-hist-row" onClick={() => onOpenScan(s.id)}>
                      <code className="bd-seq">{s.id}</code>
                      <code className="bd-row-main">{s.sourceRef}</code>
                      <span className="bd-pill bd-pill-dim">{s.summary.crossFileChains} chains</span>
                      <span className="bd-pill bd-pill-green">{s.summary.fixedVerified} fixed</span>
                      <span className="bd-pill bd-pill-amber">{s.summary.manualReview} review</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
