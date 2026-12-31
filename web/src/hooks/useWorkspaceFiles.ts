import { useEffect, useState } from 'react';
import { addWorkspaceProject, fetchWorkspaceFile, fetchWorkspaceStatus, fetchWorkspaceTree, removeWorkspaceProject, type SavedWorkspace, type WorkspaceTreeNode } from '../api/api.ts';
import type { PreviewFileData } from '../components/preview/previewUtils.ts';
import type { RsTab } from '../lib/rightSidebarUtils.ts';
export interface WorkspaceFilesDeps {
  onSelectFile: (path: string) => void;
  openSurface: (tab: RsTab) => void;
}
export function useWorkspaceFiles({ onSelectFile, openSurface }: WorkspaceFilesDeps) {
  const [localEnabled, setLocalEnabled] = useState(false);
  const [savedProjects, setSavedProjects] = useState<SavedWorkspace[]>([]);
  const [wsRoot, setWsRoot] = useState('');
  const [wsTree, setWsTree] = useState<WorkspaceTreeNode[] | null>(null);
  const [wsError, setWsError] = useState<string | null>(null);
  const [wsBusy, setWsBusy] = useState(false);
  const [fileQuery, setFileQuery] = useState('');
  const [expandedDirs, setExpandedDirs] = useState<Set<string>>(() => new Set());
  const [diskPreview, setDiskPreview] = useState<PreviewFileData | null>(null);
  useEffect(() => {
    fetchWorkspaceStatus()
      .then((s) => {
        setLocalEnabled(s.localEnabled);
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
      setDiskPreview({
        path: res.path,
        content: res.content,
        encoding: res.encoding,
        mimeType: res.mimeType,
        size: res.size,
        binary: res.binary,
      });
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
  return {
    localEnabled,
    savedProjects,
    wsRoot, setWsRoot,
    wsTree, setWsTree,
    wsError,
    wsBusy,
    fileQuery, setFileQuery,
    expandedDirs,
    diskPreview, setDiskPreview,
    loadFolder,
    removeSaved,
    openDiskFile,
    toggleDir,
  };
}
