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
  Globe,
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
  type SavedWorkspace,
  type ScanListItem,
  type ScanRun,
  type WorkspaceTreeNode,
} from '../../api/api.ts';
import type { AppView } from '../layout/Sidebar.tsx';
import type { ComposerContextState } from '../../api/apiTypes.ts';
import {
  findingCountByFile,
  findingLinesByFile,
  githubFileUrl,
  groupFilesByDirectory,
  type RsTab,
} from '../../lib/rightSidebarUtils.ts';
import { ContextPanel } from '../composer/ContextPanel.tsx';
import { RsStartPage } from './RsStartPage.tsx';
import './rightSidebar.css';
import './rsPanels.css';
interface RightSidebarProps {
  run: ScanRun | null;
  history: ScanListItem[];
  open: boolean;
  width: number;
  userId?: string;
  onWidthChange: (width: number) => void;
  onResizingChange: (resizing: boolean) => void;
  onClose: () => void;
  previewPath: string | null;
  requestedTab?: RsTab | null;
  onRequestedTabHandled?: () => void;
  composerContext: ComposerContextState;
  onSelectFile: (path: string) => void;
  onOpenScan: (id: string) => void;
  onRefreshHistory: () => void;
  onOpenView: (view: AppView) => void;
  onOpenPanel: () => void;
}
const RAIL: Array<{ tab: RsTab; label: string; icon: typeof FolderTree }> = [
  { tab: 'start', label: 'Start', icon: LayoutGrid },
  { tab: 'files', label: 'Files', icon: FolderTree },
  { tab: 'browser', label: 'Browser', icon: Globe },
  { tab: 'preview', label: 'Preview', icon: FileText },
  { tab: 'runs', label: 'Scan Runs', icon: History },
  { tab: 'details', label: 'Details', icon: Info },
];
import { useWorkspaceFiles } from '../../hooks/useWorkspaceFiles.ts';
import { usePanelResize } from '../../hooks/usePanelResize.ts';
import { RsFilesTab } from './RsFilesTab.tsx';
import { RsBrowserTab, type BrowserOpenRequest } from './RsBrowserTab.tsx';
import { RsPreviewTab } from './RsPreviewTab.tsx';
import { RsRunsTab } from './RsRunsTab.tsx';
import { RsDetailsTab } from './RsDetailsTab.tsx';
export function RightSidebar({
  run,
  history,
  open,
  width,
  userId,
  onWidthChange,
  onResizingChange,
  onClose,
  previewPath,
  requestedTab,
  onRequestedTabHandled,
  composerContext,
  onSelectFile,
  onOpenScan,
  onRefreshHistory,
  onOpenView,
  onOpenPanel,
}: RightSidebarProps) {
  const [openTabs, setOpenTabs] = useState<RsTab[]>(['start']);
  const [activeTab, setActiveTab] = useState<RsTab>('start');
  const [browserReq, setBrowserReq] = useState<BrowserOpenRequest | null>(null);

  useEffect(() => {
    let es: EventSource | null = null;
    try {
      const token = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('gateloom-session-token') : null;
      es = new EventSource(token ? `/api/events?token=${encodeURIComponent(token)}` : '/api/events');
      es.addEventListener('browser:open', (ev) => {
        try {
          const data = JSON.parse((ev as MessageEvent).data) as { url?: string; mode?: string };
          if (!data.url) return;
          setBrowserReq({ url: data.url, mode: data.mode === 'live' ? 'live' : 'audit', seq: Date.now() });
          setOpenTabs((tabs) => (tabs.includes('browser') ? tabs : [...tabs, 'browser']));
          setActiveTab('browser');
          onOpenPanel();
        } catch {
          // ignore malformed event
        }
      });
    } catch {
      // EventSource unavailable in non-browser envs
    }
    return () => {
      es?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const {
    localEnabled, savedProjects, wsRoot, setWsRoot, wsTree, setWsTree, wsError, wsBusy,
    fileQuery, setFileQuery, expandedDirs, diskPreview, setDiskPreview,
    loadFolder, removeSaved, openDiskFile, toggleDir,
  } = useWorkspaceFiles({ onSelectFile, openSurface });
  const { startResize } = usePanelResize(width, onWidthChange, onResizingChange);
  const isExpanded = width >= 520;
  const groups = useMemo(() => (run ? groupFilesByDirectory(run) : []), [run]);
  const counts = useMemo(() => (run ? findingCountByFile(run) : new Map<string, number>()), [run]);
  const flaggedLines = useMemo(() => (run ? findingLinesByFile(run) : new Map<string, Set<number>>()), [run]);
  const activePath =
    diskPreview && (!previewPath || diskPreview.path === previewPath)
      ? diskPreview.path
      : previewPath && run?.files.some((f) => f.path === previewPath)
        ? previewPath
        : (diskPreview?.path ?? run?.files[0]?.path ?? null);
  const activeScannedFile = run?.files.find((f) => f.path === activePath) ?? null;
  const isDiskActive = Boolean(diskPreview && diskPreview.path === activePath);
  const activeContent = isDiskActive ? diskPreview!.content : (activeScannedFile?.content ?? null);
  const activeLines = activeContent !== null && !(isDiskActive && diskPreview?.encoding === 'base64') ? activeContent.split('\n') : [];
  const activeFlagged = activePath ? flaggedLines.get(activePath) : undefined;
  const githubUrl = run && activePath ? githubFileUrl(run.sourceRef, activePath) : null;
  useEffect(() => {
    if (previewPath) {
      setDiskPreview((cur) => (cur && cur.path === previewPath ? cur : null));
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
  const rail = (
    <nav className="rs-rail" aria-label="Right sidebar surfaces">
      {RAIL.filter(({ tab }) => tab !== 'preview' || activePath !== null || openTabs.includes('preview')).map(({ tab, label, icon: Icon }) => {
        const displayLabel = tab === 'preview' && activePath ? (activePath.split(/[\\/]/).pop() ?? label) : label;
        return (
          <button
            key={tab}
            className={`rs-rail-btn ${open && activeTab === tab ? 'rs-rail-btn-active' : ''}`}
            title={displayLabel}
            aria-label={displayLabel}
            onClick={() => (open && activeTab === tab ? onClose() : openSurface(tab))}
          >
            <Icon size={17} />
          </button>
        );
      })}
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
              const tabLabel = tab === 'preview' && activePath
                ? (activePath.split(/[\\/]/).pop() ?? meta?.label ?? tab)
                : (meta?.label ?? tab);
              return (
                <span key={tab} className={`rs-tab-chip ${activeTab === tab ? 'rs-tab-chip-active' : ''}`}>
                  <button className="rs-tab-main" role="tab" aria-selected={activeTab === tab} onClick={() => setActiveTab(tab)} title={tab === 'preview' && activePath ? activePath : tabLabel}>
                    <Icon size={13} /> {tabLabel}
                  </button>
                  <button className="rs-tab-x" aria-label={`Close ${tabLabel}`} onClick={() => closeTab(tab)}>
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
              <ContextPanel
                context={composerContext}
                messageCount={composerContext.messageCount}
                messageChars={composerContext.messageChars}
              />
            )}
            {activeTab === 'files' && (
              <RsFilesTab
                run={run}
                localEnabled={localEnabled}
                wsRoot={wsRoot}
                onWsRootChange={setWsRoot}
                wsBusy={wsBusy}
                savedProjects={savedProjects}
                wsTree={wsTree}
                onClearWsTree={() => setWsTree(null)}
                wsError={wsError}
                fileQuery={fileQuery}
                onFileQueryChange={setFileQuery}
                groups={groups}
                counts={counts}
                activePath={activePath}
                onLoadFolder={loadFolder}
                onRemoveSaved={removeSaved}
                onOpenDiskFile={openDiskFile}
                expandedDirs={expandedDirs}
                onToggleDir={toggleDir}
                onOpenScannedFile={openScannedFile}
                onOpenComposer={() => onOpenView('composer')}
                onSelectGitHubFile={(file) => {
                  setDiskPreview({
                    path: file.path,
                    content: file.content,
                    encoding: file.encoding,
                    mimeType: file.mimeType,
                    size: file.size,
                    binary: file.binary,
                  });
                  onSelectFile(file.path);
                  openSurface('preview');
                }}
              />
            )}
            {activeTab === 'browser' && <RsBrowserTab userId={userId} requestedUrl={browserReq} />}
            {activeTab === 'preview' && (
              <RsPreviewTab
                activePath={activePath}
                githubUrl={githubUrl}
                activeContent={activeContent}
                activeLines={activeLines}
                activeFlagged={activeFlagged}
                activeFile={diskPreview && diskPreview.path === activePath ? diskPreview : null}
              />
            )}
            {activeTab === 'runs' && (
              <RsRunsTab history={history} run={run} onOpenScan={onOpenScan} onRefreshHistory={onRefreshHistory} />
            )}
            {activeTab === 'details' && <RsDetailsTab run={run} githubUrl={githubUrl} activePath={activePath} />}
          </div>
        </aside>
      </div>
      {rail}
    </>
  );
}
