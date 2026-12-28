import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  CircleDot,
  FileCode2,
  FileText,
  Folder,
  FolderOpen,
  FolderTree,
  History,
  Info,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  addWorkspaceProject,
  fetchWorkspaceFile,
  fetchWorkspaceStatus,
  fetchWorkspaceTree,
  removeWorkspaceProject,
  type SavedWorkspace,
  type ScanListItem,
  type ScanRun,
  type WorkspaceTreeNode,
} from '../api.ts';
import type { AppView } from './Sidebar.tsx';
import {
  findingCountByFile,
  findingLinesByFile,
  githubFileUrl,
  groupFilesByDirectory,
  type RsTab,
} from '../rightSidebarUtils.ts';
import { ContextPanel } from './ContextPanel.tsx';
import { RsStartPage } from './RsStartPage.tsx';
import './rightSidebar.css';

interface RightSidebarProps {
  run: ScanRun | null;
  history: ScanListItem[];
  open: boolean;
  width: number;
  onWidthChange: (width: number) => void;
  onResizingChange: (resizing: boolean) => void;
  onClose: () => void;
  previewPath: string | null;
  requestedTab?: RsTab | null;
  onRequestedTabHandled?: () => void;
  messageCount?: number;
  messageChars?: number;
  onSelectFile: (path: string) => void;
  onOpenScan: (id: string) => void;
  onRefreshHistory: () => void;
  onOpenView: (view: AppView) => void;
  onOpenPanel: () => void;
}

const RAIL: Array<{ tab: RsTab; label: string; icon: typeof FolderTree }> = [
  { tab: 'start', label: 'Start', icon: LayoutGrid },
  { tab: 'files', label: 'Files', icon: FolderTree },
  { tab: 'preview', label: 'Preview', icon: FileText },
  { tab: 'runs', label: 'Scan Runs', icon: History },
  { tab: 'details', label: 'Details', icon: Info },
];

function TreeRows({
  nodes,
  depth,
  query,
  expanded,
  onToggle,
  activeRel,
  counts,
  onOpenFile,
}: {
  nodes: WorkspaceTreeNode[];
  depth: number;
  query: string;
  expanded: Set<string>;
  onToggle: (relPath: string) => void;
  activeRel: string | null;
  counts: Map<string, number>;
  onOpenFile: (relPath: string) => void;
}) {
  const q = query.trim().toLowerCase();
  return (
    <>
      {nodes.map((node) => {
        if (node.kind === 'dir') {
          const isOpen = q.length > 0 || expanded.has(node.relPath);
          const children = node.children ?? [];
          if (q.length > 0) {
            const hasMatch = JSON.stringify(children).toLowerCase().includes(q) || node.name.toLowerCase().includes(q);
            if (!hasMatch) return null;
          }
          return (
            <div key={node.relPath}>
              <button
                className="rs-file-row rs-dir-row"
                style={{ paddingLeft: 6 + depth * 12 }}
                onClick={() => onToggle(node.relPath)}
              >
                {isOpen ? <ChevronDown size={13} className="muted" /> : <ChevronRight size={13} className="muted" />}
                {isOpen ? <FolderOpen size={13} style={{ color: '#fbbf24' }} /> : <Folder size={13} style={{ color: '#fbbf24' }} />}
                <span>{node.name}</span>
              </button>
              {isOpen && (
                <TreeRows
                  nodes={children}
                  depth={depth + 1}
                  query={query}
                  expanded={expanded}
                  onToggle={onToggle}
                  activeRel={activeRel}
                  counts={counts}
                  onOpenFile={onOpenFile}
                />
              )}
            </div>
          );
        }
        if (q.length > 0 && !node.relPath.toLowerCase().includes(q)) return null;
        return (
          <button
            key={node.relPath}
            className={`rs-file-row ${node.relPath === activeRel ? 'rs-file-active' : ''}`}
            style={{ paddingLeft: 20 + depth * 12 }}
            onClick={() => onOpenFile(node.relPath)}
          >
            <FileCode2 size={13} className="muted" />
            <span>{node.name}</span>
            {(counts.get(node.relPath) ?? 0) > 0 && (
              <span className="badge badge-red rs-file-count">{counts.get(node.relPath)}</span>
            )}
          </button>
        );
      })}
    </>
  );
}

export function RightSidebar({
  run,
  history,
  open,
  width,
  onWidthChange,
  onResizingChange,
  onClose,
  previewPath,
  requestedTab,
  onRequestedTabHandled,
  messageCount = 0,
  messageChars = 0,
  onSelectFile,
  onOpenScan,
  onRefreshHistory,
  onOpenView,
  onOpenPanel,
}: RightSidebarProps) {
  const [openTabs, setOpenTabs] = useState<RsTab[]>(['start']);
  const [activeTab, setActiveTab] = useState<RsTab>('start');
  const [localEnabled, setLocalEnabled] = useState(false);
  const [savedProjects, setSavedProjects] = useState<SavedWorkspace[]>([]);
  const [wsRoot, setWsRoot] = useState('');
  const [wsTree, setWsTree] = useState<WorkspaceTreeNode[] | null>(null);
  const [wsError, setWsError] = useState<string | null>(null);
  const [wsBusy, setWsBusy] = useState(false);
  const [fileQuery, setFileQuery] = useState('');
  const [expandedDirs, setExpandedDirs] = useState<Set<string>>(() => new Set(['server', 'web', 'docs', '.github']));
  const [diskPreview, setDiskPreview] = useState<{ path: string; content: string } | null>(null);
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);

  useEffect(() => {
    fetchWorkspaceStatus()
      .then((s) => {
        setLocalEnabled(s.localEnabled);
        if (s.defaultRoot) setWsRoot((prev) => prev || s.defaultRoot || '');
        if (s.projects) setSavedProjects(s.projects);
      })
      .catch(() => { });
  }, []);

  useEffect(() => {
    const bridge = window.gateloomDesktop;
    if (!bridge?.onFolderPicked) return;
    return bridge.onFolderPicked((folderPath) => {
      openSurface('files');
      void loadFolder(undefined, folderPath);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    previewPath && run?.files.some((f) => f.path === previewPath)
      ? previewPath
      : (diskPreview?.path ?? run?.files[0]?.path ?? null);
  const activeScannedFile = run?.files.find((f) => f.path === activePath) ?? null;
  const activeContent = diskPreview && diskPreview.path === activePath ? diskPreview.content : (activeScannedFile?.content ?? null);
  const activeLines = activeContent !== null ? activeContent.split('\n') : [];
  const activeFlagged = activePath ? flaggedLines.get(activePath) : undefined;
  const githubUrl = run && activePath ? githubFileUrl(run.sourceRef, activePath) : null;

  useEffect(() => {
    if (previewPath) {
      setDiskPreview(null);
      openSurface('preview');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewPath]);

  useEffect(() => {
    if (requestedTab) {
      openSurface(requestedTab);
      onRequestedTabHandled?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedTab]);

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

  function openScannedFile(path: string) {
    setDiskPreview(null);
    onSelectFile(path);
    openSurface('preview');
  }

  async function loadFolder(e?: React.FormEvent, explicitPath?: string) {
    e?.preventDefault();
    const target = (explicitPath ?? wsRoot).trim();
    if (!target) return;
    setWsBusy(true);
    setWsError(null);
    try {
      const res = await fetchWorkspaceTree(target, 3);
      setWsRoot(res.root);
      setWsTree(res.tree);
      addWorkspaceProject(res.root)
        .then((saved) => setSavedProjects(saved.projects))
        .catch(() => { });
    } catch (err) {
      setWsError(err instanceof Error ? err.message : 'Failed to load folder');
      setWsTree(null);
    } finally {
      setWsBusy(false);
    }
  }

  async function removeSaved(id: string) {
    try {
      const next = await removeWorkspaceProject(id);
      setSavedProjects(next);
    } catch {
      // ignore
    }
  }

  async function openDiskFile(relPath: string) {
    setWsError(null);
    try {
      const res = await fetchWorkspaceFile(wsRoot.trim(), relPath);
      setDiskPreview({ path: res.path, content: res.content });
      onSelectFile(res.path);
      openSurface('preview');
    } catch (err) {
      setWsError(err instanceof Error ? err.message : 'Failed to read file');
    }
  }

  function toggleDir(relPath: string) {
    setExpandedDirs((prev) => {
      const next = new Set(prev);
      if (next.has(relPath)) next.delete(relPath);
      else next.add(relPath);
      return next;
    });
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

            {activeTab === 'context' && (
              <ContextPanel run={run} messageCount={messageCount} messageChars={messageChars} />
            )}

            {activeTab === 'files' && (
              <div>
                {localEnabled ? (
                  <>
                    <form className="rs-ws-form" onSubmit={(e) => void loadFolder(e)}>
                      <input
                        type="text"
                        value={wsRoot}
                        onChange={(e) => setWsRoot(e.target.value)}
                        placeholder="/path/to/any/local/repo"
                        aria-label="Local workspace folder path"
                      />
                      {window.gateloomDesktop?.isDesktop && (
                        <button
                          className="btn"
                          type="button"
                          title="Browse folder…"
                          disabled={wsBusy}
                          onClick={async () => {
                            const picked = await window.gateloomDesktop?.pickFolder();
                            if (picked) void loadFolder(undefined, picked);
                          }}
                        >
                          <FolderOpen size={13} />
                        </button>
                      )}
                      <button className="btn btn-primary" type="submit" disabled={wsBusy}>
                        {wsBusy ? '…' : 'Open'}
                      </button>
                    </form>
                    {savedProjects.length > 0 && (
                      <div className="rs-saved-list" aria-label="Saved workspaces">
                        {savedProjects.map((proj) => (
                          <span
                            key={proj.id}
                            className={`rs-saved-pill ${proj.path === wsRoot && wsTree ? 'rs-saved-pill-active' : ''} ${!proj.available ? 'rs-saved-pill-missing' : ''}`}
                          >
                            <button
                              type="button"
                              className="rs-saved-open"
                              title={proj.available ? proj.path : `Missing on disk: ${proj.path}`}
                              disabled={!proj.available}
                              onClick={() => void loadFolder(undefined, proj.path)}
                            >
                              <Folder size={11} /> {proj.title}
                            </button>
                            <button
                              type="button"
                              className="rs-saved-rm"
                              title="Remove from saved list (files stay untouched)"
                              aria-label={`Remove ${proj.title}`}
                              onClick={() => void removeSaved(proj.id)}
                            >
                              <X size={10} />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="muted" style={{ marginBottom: 8, fontSize: 11 }}>
                    Local folder browsing requires <code>GATELOOM_ALLOW_LOCAL_PATHS=1</code>. Showing scanned repo files.
                  </p>
                )}

                <div className="rs-search-box">
                  <Search size={12} />
                  <input
                    type="text"
                    value={fileQuery}
                    onChange={(e) => setFileQuery(e.target.value)}
                    placeholder="Filter files…"
                    aria-label="Filter files"
                  />
                </div>

                {wsError && <div className="error-box" style={{ marginBottom: 8, fontSize: 11 }}>{wsError}</div>}

                {wsTree ? (
                  <div className="rs-tree">
                    <div className="rs-group-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>local folder</span>
                      <button className="rs-clear-ws" onClick={() => setWsTree(null)}>use scan</button>
                    </div>
                    <TreeRows
                      nodes={wsTree}
                      depth={0}
                      query={fileQuery}
                      expanded={expandedDirs}
                      onToggle={toggleDir}
                      activeRel={activePath}
                      counts={counts}
                      onOpenFile={(rel) => void openDiskFile(rel)}
                    />
                  </div>
                ) : !run ? (
                  <div className="rs-empty">
                    <div className="rs-medallion"><ShieldCheck size={22} /></div>
                    <p>Open a local folder above or run a scan.</p>
                    <button className="btn btn-primary" onClick={() => onOpenView('composer')}>
                      Open Composer to scan
                    </button>
                  </div>
                ) : (
                  <div>
                    {groups.map((g) => {
                      const matched = g.files.filter(
                        (f) => !fileQuery.trim() || f.path.toLowerCase().includes(fileQuery.trim().toLowerCase())
                      );
                      if (matched.length === 0) return null;
                      return (
                        <div key={g.dir}>
                          <div className="rs-group-label">{g.dir === '.' ? 'workspace root' : g.dir}</div>
                          {matched.map((f) => (
                            <button
                              key={f.path}
                              className={`rs-file-row ${f.path === activePath ? 'rs-file-active' : ''}`}
                              onClick={() => openScannedFile(f.path)}
                            >
                              <FileCode2 size={14} className="muted" />
                              <span>{f.path.split('/').pop()}</span>
                              {(counts.get(f.path) ?? 0) > 0 && (
                                <span className="badge badge-red rs-file-count">{counts.get(f.path)}</span>
                              )}
                            </button>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'preview' && (
              <div>
                <div className="section-head">
                  <code style={{ fontSize: 12 }}>{activePath ?? '—'}</code>
                  {githubUrl && (
                    <a className="btn btn-ghost" href={githubUrl} target="_blank" rel="noreferrer">
                      Open on GitHub
                    </a>
                  )}
                </div>
                {activeContent !== null ? (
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

            {activeTab === 'runs' && (
              <div>
                <div className="section-head" style={{ marginBottom: 10 }}>
                  <span style={{ fontSize: 12, fontWeight: 600 }}>Scan Runs ({history.length})</span>
                  <button className="btn btn-ghost" onClick={onRefreshHistory} title="Refresh saved scan runs">
                    <RefreshCw size={12} /> Refresh
                  </button>
                </div>
                {history.length === 0 ? (
                  <p className="muted" style={{ fontSize: 12 }}>No saved scan runs yet.</p>
                ) : (
                  <div className="history-list">
                    {history.map((s) => (
                      <button
                        key={s.id}
                        className={`history-item ${run?.id === s.id ? 'rs-file-active' : ''}`}
                        onClick={() => onOpenScan(s.id)}
                        style={{ padding: '9px 10px', textAlign: 'left' }}
                      >
                        <span className="history-main" style={{ minWidth: 0 }}>
                          <code style={{ fontSize: 11.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block' }}>
                            {s.sourceRef.replace(/^https:\/\/github\.com\//, '')}
                          </code>
                          <span className="muted" style={{ fontSize: 10.5 }}>
                            {s.id} · {s.sourceType} · {new Date(s.createdAt).toLocaleTimeString()}
                          </span>
                        </span>
                        <span className="history-stats" style={{ flexWrap: 'wrap', gap: 4 }}>
                          <span className="sev-tag" style={{ fontSize: 10 }}>{s.summary.totalFindings}f</span>
                          <span className="badge badge-green" style={{ fontSize: 9.5 }}>{s.summary.fixedVerified}✓</span>
                          {s.summary.manualReview > 0 && (
                            <span className="badge badge-amber" style={{ fontSize: 9.5 }}>{s.summary.manualReview}m</span>
                          )}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'details' && (
              !run ? (
                <div className="rs-empty">
                  <div className="rs-medallion"><ShieldCheck size={22} /></div>
                  <p>No scan loaded yet.</p>
                </div>
              ) : (
                <div className="rs-details">
                  <p><strong>Source</strong><br /><code>{run.sourceRef}</code></p>
                  <p><strong>Scan id</strong><br /><code>{run.id}</code></p>
                  <p><strong>Mode</strong><br />{run.llmMode} · {run.summary.totalFiles} file(s) · {run.summary.totalFindings} finding(s)</p>
                  <p><strong>Agents</strong><br />{run.agents.length} executed (see Trajectory in bottom dock)</p>
              {run.sessionId && <p><strong>Session / Conversation</strong><br /><code>{run.sessionId}</code></p>}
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
              )
            )}
          </div>
        </aside>
      </div>
      {rail}
    </>
  );
}
