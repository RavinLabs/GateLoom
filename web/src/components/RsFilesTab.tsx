import { ChevronDown, ChevronRight, FileCode2, Folder, FolderOpen, Search, ShieldCheck, X } from 'lucide-react';
import type { ScanRun, WorkspaceTreeNode } from '../api.ts';
import { RsGitHubSection } from './RsGitHubSection.tsx';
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
export interface RsFilesTabProps {
  run: ScanRun | null;
  localEnabled: boolean;
  wsRoot: string;
  onWsRootChange: (v: string) => void;
  wsBusy: boolean;
  savedProjects: Array<{ id: string; title: string; path: string; available: boolean }>;
  wsTree: WorkspaceTreeNode[] | null;
  onClearWsTree: () => void;
  wsError: string | null;
  fileQuery: string;
  onFileQueryChange: (v: string) => void;
  groups: Array<{ dir: string; files: ScanRun['files'] }>;
  counts: Map<string, number>;
  activePath: string | null;
  onLoadFolder: (e?: React.FormEvent, explicitPath?: string) => void;
  onPickFolder: () => void;
  onRemoveSaved: (id: string) => void;
  onOpenDiskFile: (rel: string) => void;
  expandedDirs: Set<string>;
  onToggleDir: (rel: string) => void;
  onOpenScannedFile: (path: string) => void;
  onOpenComposer: () => void;
  onSelectGitHubFile?: (file: { fullName: string; path: string; content: string }) => void;
}
// Body below is the local-workspace browser + GitHub App explorer + scanned-files fallback.
export function RsFilesTab(props: RsFilesTabProps) {
  const { run, localEnabled, wsRoot, onWsRootChange: setWsRoot, wsBusy, savedProjects, wsTree, onClearWsTree: setWsTreeNull, wsError, fileQuery, onFileQueryChange: setFileQuery, groups, counts, activePath, onLoadFolder: loadFolder, onPickFolder, onRemoveSaved: removeSaved, onOpenDiskFile: openDiskFile, expandedDirs, onToggleDir: toggleDir, onOpenScannedFile: openScannedFile, onOpenComposer, onSelectGitHubFile } = props;
  const wsTreeEmpty = false;
  void wsTreeEmpty;
  return (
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
                    Local folder browsing is disabled in hosted SaaS mode. Use GitHub App repos below.
                  </p>
                )}
                <RsGitHubSection query={fileQuery} onSelectRepoFile={onSelectGitHubFile} />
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
                      <button className="rs-clear-ws" onClick={() => setWsTreeNull()}>use scan</button>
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
                    <button className="btn btn-primary" onClick={onOpenComposer}>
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
                          <div className="rs-group-label">{g.dir === '.' ? (localEnabled ? 'workspace root' : 'scanned repo files') : g.dir}</div>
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
  );
}
