import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileCode2,
  FileText,
  FolderTree,
  Info,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Plus,
  ShieldCheck,
  SquareTerminal,
  X,
} from 'lucide-react';
import type { ScanRun } from '../api.ts';
import type { AppView } from './Sidebar.tsx';
import {
  findingCountByFile,
  findingLinesByFile,
  githubFileUrl,
  groupFilesByDirectory,
  type RsTab,
} from '../rightSidebarUtils.ts';
import { RsStartPage } from './RsStartPage.tsx';
import './rightSidebar.css';


interface RightSidebarProps {
  run: ScanRun | null;
  open: boolean;
  width: number;
  onWidthChange: (width: number) => void;
  onResizingChange: (resizing: boolean) => void;
  onClose: () => void;
  previewPath: string | null;
  onSelectFile: (path: string) => void;
  onOpenView: (view: AppView) => void;
  onOpenPanel: () => void;
}

const RAIL: Array<{ tab: RsTab; label: string; icon: typeof FolderTree }> = [
  { tab: 'start', label: 'Start', icon: LayoutGrid },
  { tab: 'files', label: 'Files', icon: FolderTree },
  { tab: 'preview', label: 'Preview', icon: FileText },
  { tab: 'terminal', label: 'Terminal', icon: SquareTerminal },
  { tab: 'details', label: 'Details', icon: Info },
];

export function RightSidebar({
  run,
  open,
  width,
  onWidthChange,
  onResizingChange,
  onClose,
  previewPath,
  onSelectFile,
  onOpenView,
  onOpenPanel,
}: RightSidebarProps) {
  const [openTabs, setOpenTabs] = useState<RsTab[]>(['start']);
  const [activeTab, setActiveTab] = useState<RsTab>('start');
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);

  useEffect(() => {
    function onPointerMove(e: PointerEvent) {
      if (!dragRef.current) return;
      const delta = dragRef.current.startX - e.clientX;
      onWidthChange(dragRef.current.startWidth + delta);
    }
    function onPointerUp() {
      if (!dragRef.current) return;
      dragRef.current = null;
      onResizingChange(false);
    }
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [onWidthChange, onResizingChange]);

  function startResize(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    dragRef.current = { startX: e.clientX, startWidth: width };
    onResizingChange(true);
  }

  const isExpanded = width >= 520;

  const groups = useMemo(() => (run ? groupFilesByDirectory(run) : []), [run]);
  const counts = useMemo(() => (run ? findingCountByFile(run) : new Map<string, number>()), [run]);
  const flaggedLines = useMemo(() => (run ? findingLinesByFile(run) : new Map<string, Set<number>>()), [run]);

  const activePath =
    previewPath && run?.files.some((f) => f.path === previewPath) ? previewPath : (run?.files[0]?.path ?? null);
  const activeFile = run?.files.find((f) => f.path === activePath) ?? null;
  const activeLines = activeFile?.content?.split('\n') ?? [];
  const activeFlagged = activePath ? flaggedLines.get(activePath) : undefined;
  const githubUrl = run && activePath ? githubFileUrl(run.sourceRef, activePath) : null;

  // External preview requests (finding click) open/activate the Preview tab.
  useEffect(() => {
    if (previewPath) openSurface('preview');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewPath]);

  function openSurface(tab: RsTab) {
    onOpenPanel();
    setOpenTabs((tabs) => (tabs.includes(tab) ? tabs : [...tabs, tab]));
    setActiveTab(tab);
  }

  function closeTab(tab: RsTab) {
    setOpenTabs((tabs) => {
      const next = tabs.filter((t) => t !== tab);
      if (tab === activeTab) {
        setActiveTab(next.includes('start') ? 'start' : (next[next.length - 1] ?? 'start'));
      }
      return next;
    });
  }

  function openFile(path: string) {
    onSelectFile(path);
    openSurface('preview');
  }

  const rail = (
    <nav className="rs-rail" aria-label="Right sidebar surfaces">
      {RAIL.map(({ tab, label, icon: Icon }) => (
        <button
          key={tab}
          className={`rs-rail-btn ${open && activeTab === tab ? 'rs-rail-btn-active' : ''}`}
          title={label}
          aria-label={label}
          onClick={() => (open && activeTab === tab ? onClose() : openSurface(tab))}
        >
          <Icon size={17} />
        </button>
      ))}
      <button className="rs-rail-btn" title="Open Start" aria-label="Open Start" onClick={() => openSurface('start')}>
        <Plus size={17} />
      </button>
    </nav>
  );

  if (!open) return rail;


  return (
    <>
      <div className="rs-dock-wrap">
        <div
          className="rs-resize-handle"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize side panel"
          title="Drag to resize · Double-click to reset width"
          onPointerDown={startResize}
          onDoubleClick={() => onWidthChange(360)}
        />
        <aside className="right-sidebar rs-slide-in" aria-label="Right sidebar">
          <div className="rs-tabbar" role="tablist" aria-label="Sidebar tabs">
            {openTabs.map((tab) => {
              const meta = RAIL.find((r) => r.tab === tab);
              const Icon = meta?.icon ?? LayoutGrid;
              return (
                <span key={tab} className={`rs-tab-chip ${activeTab === tab ? 'rs-tab-chip-active' : ''}`}>
                  <button className="rs-tab-main" role="tab" aria-selected={activeTab === tab} onClick={() => setActiveTab(tab)}>
                    <Icon size={13} /> {meta?.label ?? tab}
                  </button>
                  <button className="rs-tab-x" aria-label={`Close ${meta?.label ?? tab}`} onClick={() => closeTab(tab)}>
                    <X size={12} />
                  </button>
                </span>
              );
            })}
            <button className="rs-tab-plus" title="Open Start" aria-label="Open Start" onClick={() => openSurface('start')}>
              <Plus size={14} />
            </button>
            <button
              className="rs-tab-expand"
              title={isExpanded ? 'Restore width (360px)' : 'Expand panel (560px)'}
              aria-label={isExpanded ? 'Restore panel width' : 'Expand panel width'}
              onClick={() => onWidthChange(isExpanded ? 360 : 560)}
            >
              {isExpanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
          </div>

        <div className="rs-body" key={activeTab}>
          {activeTab === 'start' && <RsStartPage run={run} onOpenSurface={openSurface} onOpenView={onOpenView} />}

          {activeTab !== 'start' && !run && (
            <div className="rs-empty">
              <div className="rs-medallion"><ShieldCheck size={22} /></div>
              <p>No scan loaded yet.</p>
              <button className="btn btn-primary" onClick={() => onOpenView('composer')}>
                Open Composer to scan
              </button>
            </div>
          )}

          {run && activeTab === 'files' && (
            <div>
              {groups.map((g) => (
                <div key={g.dir}>
                  <div className="rs-group-label">{g.dir === '.' ? 'workspace root' : g.dir}</div>
                  {g.files.map((f) => (
                    <button
                      key={f.path}
                      className={`rs-file-row ${f.path === activePath ? 'rs-file-active' : ''}`}
                      onClick={() => openFile(f.path)}
                    >
                      <FileCode2 size={14} className="muted" />
                      <span>{f.path.split('/').pop()}</span>
                      {(counts.get(f.path) ?? 0) > 0 && (
                        <span className="badge badge-red rs-file-count">{counts.get(f.path)}</span>
                      )}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          )}

          {run && activeTab === 'preview' && (
            <div>
              <div className="section-head">
                <code style={{ fontSize: 12 }}>{activePath ?? '—'}</code>
                {githubUrl && (
                  <a className="btn btn-ghost" href={githubUrl} target="_blank" rel="noreferrer">
                    Open on GitHub
                  </a>
                )}
              </div>
              {activeFile ? (
                <div className="rs-preview" role="region" aria-label={`Preview of ${activePath}`}>
                  {activeLines.map((line, i) => {
                    const lineNo = i + 1;
                    const flagged = activeFlagged?.has(lineNo);
                    return (
                      <div key={i} className={`rs-preview-line ${flagged ? 'rs-line-flagged' : ''}`}>
                        <span className="rs-preview-lineno">{lineNo}</span>
                        <span className="rs-preview-text">{line || ' '}</span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="muted">Select a file in the Files tab.</p>
              )}
              {activeFlagged && activeFlagged.size > 0 && (
                <p className="muted" style={{ marginTop: 8 }}>
                  Highlighted lines have findings ({[...activeFlagged].join(', ')}).
                </p>
              )}
            </div>
          )}

          {run && activeTab === 'terminal' && (
            <div>
              <div className="rs-terminal" role="log" aria-label="Scan activity terminal">
                <div><span className="tl-stage">$</span> gateloom scan {run.sourceRef}</div>
                {run.auditTrail.map((ev) => (
                  <div key={ev.seq}>
                    <span className="tl-stage">#{ev.seq} {ev.stage}</span> {ev.message}
                  </div>
                ))}
                <div><span className="tl-stage">$</span> exit: scan completed, audit chain {run.auditChainValid ? 'VALID' : 'BROKEN'}</div>
              </div>
              <p className="muted" style={{ marginTop: 8 }}>
                Activity log of the current scan. For a live shell use the CLI:{' '}
                <code>cd server && npm run gate -- scan &lt;path|url&gt;</code>
              </p>
            </div>
          )}

          {run && activeTab === 'details' && (
            <div className="rs-details">
              <p><strong>Source</strong><br /><code>{run.sourceRef}</code></p>
              <p><strong>Scan id</strong><br /><code>{run.id}</code></p>
              <p><strong>Mode</strong><br />{run.llmMode} · {run.summary.totalFiles} file(s) · {run.summary.totalFindings} finding(s)</p>
              <p><strong>Agents</strong><br />{run.agents.length} executed (see Overview swarm panel)</p>
              {githubUrl && (
                <p>
                  <a className="btn btn-ghost" href={githubUrl} target="_blank" rel="noreferrer">
                    Open {activePath} on GitHub
                  </a>
                </p>
              )}
              <p className="kicker" style={{ marginTop: 12 }}>Summary JSON</p>
              <pre className="rs-json">{JSON.stringify(run.summary, null, 2)}</pre>
            </div>
          )}
        </div>
      </aside>
      </div>
      {rail}
    </>
  );
}
