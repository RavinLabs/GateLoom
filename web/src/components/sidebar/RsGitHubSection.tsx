import { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileCode2,
  Folder,
  FolderOpen,
  GitBranch,
  Github,
  RefreshCw,
  Search,
} from 'lucide-react';
import type { WorkspaceTreeNode } from '../../api/api.ts';
import { CustomSelect } from '../ui/CustomSelect.tsx';

interface GitHubAppStatus {
  configured: boolean;
  slug: string;
  installUrl: string;
  manageUrl?: string;
  installations: Array<{ installationId: string; accountLogin: string; accountType: string }>;
}

interface GitHubAppRepoItem {
  id: number;
  fullName: string;
  owner: string;
  name: string;
  defaultBranch: string;
  private: boolean;
  installationId: string;
}

const SELECTED_REPO_KEY = 'gateloom-gh-selected-repo';
const EXPANDED_DIRS_KEY = 'gateloom-gh-expanded-dirs';

// Module-level cache survives tab switching so Files never flashes, resets, or re-fetches.
const memoryCache: {
  status: GitHubAppStatus | null;
  repos: GitHubAppRepoItem[];
  trees: Map<string, WorkspaceTreeNode[]>;
} = {
  status: null,
  repos: [],
  trees: new Map(),
};

function readSavedRepo(): string {
  try {
    return localStorage.getItem(SELECTED_REPO_KEY) ?? '';
  } catch {
    return '';
  }
}

function readSavedExpanded(): Set<string> {
  try {
    const raw = localStorage.getItem(EXPANDED_DIRS_KEY);
    if (raw) {
      const arr = JSON.parse(raw) as unknown;
      if (Array.isArray(arr)) return new Set(arr.filter((x): x is string => typeof x === 'string'));
    }
  } catch {
    // ignore storage errors
  }
  return new Set(['.github', '.github/workflows']);
}

function authHeaders(): Record<string, string> {
  try {
    const token = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('gateloom-session-token') : null;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

function countFiles(nodes: WorkspaceTreeNode[]): number {
  let n = 0;
  for (const node of nodes) {
    if (node.kind === 'file') n += 1;
    else if (node.children) n += countFiles(node.children);
  }
  return n;
}

function GitHubTreeRows({
  nodes,
  depth,
  query,
  expanded,
  activeFile,
  onToggle,
  onOpenFile,
}: {
  nodes: WorkspaceTreeNode[];
  depth: number;
  query: string;
  expanded: Set<string>;
  activeFile?: string | null;
  onToggle: (rel: string) => void;
  onOpenFile: (rel: string) => void;
}) {
  const q = query.trim().toLowerCase();
  return (
    <>
      {nodes.map((node) => {
        if (node.kind === 'dir') {
          const isOpen = q.length > 0 || expanded.has(node.relPath);
          const children = node.children ?? [];
          if (q && !JSON.stringify(children).toLowerCase().includes(q) && !node.name.toLowerCase().includes(q)) return null;
          return (
            <div key={node.relPath}>
              <button className="rs-file-row rs-dir-row" style={{ paddingLeft: 6 + depth * 12 }} onClick={() => onToggle(node.relPath)}>
                {isOpen ? <ChevronDown size={13} className="muted" /> : <ChevronRight size={13} className="muted" />}
                {isOpen ? <FolderOpen size={13} style={{ color: '#38bdf8' }} /> : <Folder size={13} style={{ color: '#38bdf8' }} />}
                <span>{node.name}</span>
              </button>
              {isOpen && (
                <GitHubTreeRows
                  nodes={children}
                  depth={depth + 1}
                  query={query}
                  expanded={expanded}
                  activeFile={activeFile}
                  onToggle={onToggle}
                  onOpenFile={onOpenFile}
                />
              )}
            </div>
          );
        }
        if (q && !node.relPath.toLowerCase().includes(q)) return null;
        return (
          <button
            key={node.relPath}
            className={`rs-file-row ${activeFile === node.relPath ? 'rs-file-active' : ''}`}
            style={{ paddingLeft: 20 + depth * 12 }}
            onClick={() => onOpenFile(node.relPath)}
          >
            <FileCode2 size={13} className="muted" />
            <span>{node.name}</span>
          </button>
        );
      })}
    </>
  );
}

/**
 * Full-height, state-persistent GitHub App repository explorer inside the Files tab.
 * Caches status/repos/trees across tab switches and refreshes live over SSE `/api/events`.
 */
export function RsGitHubSection({
  query,
  activeFile,
  onSelectRepoFile,
}: {
  query: string;
  activeFile?: string | null;
  onSelectRepoFile?: (file: { fullName: string; path: string; content: string; encoding?: 'utf8' | 'base64'; mimeType?: string; size?: number; binary?: boolean }) => void;
}) {
  const [status, setStatus] = useState<GitHubAppStatus | null>(() => memoryCache.status);
  const [repos, setRepos] = useState<GitHubAppRepoItem[]>(() => memoryCache.repos);
  const [selectedSlug, setSelectedSlug] = useState<string>(() => readSavedRepo() || memoryCache.repos[0]?.fullName || '');
  const [tree, setTree] = useState<WorkspaceTreeNode[] | null>(() => {
    const initialSlug = readSavedRepo() || memoryCache.repos[0]?.fullName || '';
    return initialSlug ? (memoryCache.trees.get(initialSlug) ?? null) : null;
  });
  const [localQuery, setLocalQuery] = useState(query);
  const [expanded, setExpanded] = useState<Set<string>>(() => readSavedExpanded());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const selectRepo = useCallback((slug: string) => {
    setSelectedSlug(slug);
    try {
      localStorage.setItem(SELECTED_REPO_KEY, slug);
    } catch {
      // ignore storage errors
    }
    const cached = memoryCache.trees.get(slug);
    if (cached) setTree(cached);
  }, []);

  const loadStatusAndRepos = useCallback(async (force = false) => {
    try {
      const headers = authHeaders();
      const sRes = await fetch('/api/github-app/status', { headers });
      if (!sRes.ok) return;
      const sData = (await sRes.json()) as GitHubAppStatus;
      memoryCache.status = sData;
      setStatus(sData);
      if (sData.installations.length > 0) {
        const rRes = await fetch('/api/github-app/repos', { headers });
        if (rRes.ok) {
          const rData = (await rRes.json()) as { repos?: GitHubAppRepoItem[] };
          const list = rData.repos ?? [];
          memoryCache.repos = list;
          setRepos(list);
          const saved = readSavedRepo();
          const hasSaved = saved && list.some((r) => r.fullName === saved);
          const nextSlug = hasSaved ? saved : (list[0]?.fullName ?? '');
          if (force || !selectedSlug || !list.some((r) => r.fullName === selectedSlug)) {
            if (nextSlug) selectRepo(nextSlug);
          }
        }
      } else {
        memoryCache.repos = [];
        setRepos([]);
      }
    } catch {
      // silent when offline
    }
  }, [selectedSlug, selectRepo]);

  useEffect(() => {
    if (!memoryCache.status) {
      void loadStatusAndRepos();
    }
    // Real-time SSE sync: updates repo list & active tree automatically on GitHub webhooks.
    let es: EventSource | null = null;
    try {
      if (typeof EventSource !== 'undefined') {
        es = new EventSource('/api/events');
        es.addEventListener('workspace:changed', () => {
          memoryCache.trees.clear();
          void loadStatusAndRepos(false);
        });
      }
    } catch {
      // ignore SSE setup errors in non-browser tests
    }
    return () => {
      es?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadTree = useCallback(async (repo: GitHubAppRepoItem, bypassCache = false) => {
    const cached = memoryCache.trees.get(repo.fullName);
    if (cached && !bypassCache) {
      setTree(cached);
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const qs = new URLSearchParams({
        owner: repo.owner,
        repo: repo.name,
        branch: repo.defaultBranch,
        installationId: repo.installationId,
      });
      const res = await fetch(`/api/github-app/tree?${qs.toString()}`, { headers: authHeaders() });
      const data = (await res.json()) as { tree?: WorkspaceTreeNode[]; error?: string };
      if (!res.ok) {
        setErr(data.error ?? `HTTP ${res.status}`);
        return;
      }
      const loaded = data.tree ?? [];
      memoryCache.trees.set(repo.fullName, loaded);
      setTree(loaded);
    } catch {
      setErr('Could not load repository tree.');
    } finally {
      setBusy(false);
    }
  }, []);

  const activeRepo = repos.find((r) => r.fullName === selectedSlug);

  useEffect(() => {
    if (activeRepo) void loadTree(activeRepo);
  }, [activeRepo, loadTree]);

  async function openFile(relPath: string) {
    if (!activeRepo) return;
    setErr(null);
    try {
      const qs = new URLSearchParams({
        owner: activeRepo.owner,
        repo: activeRepo.name,
        path: relPath,
        ref: activeRepo.defaultBranch,
        installationId: activeRepo.installationId,
      });
      const res = await fetch(`/api/github-app/file?${qs.toString()}`, { headers: authHeaders() });
      const data = (await res.json()) as {
        content?: string;
        encoding?: 'utf8' | 'base64';
        mimeType?: string;
        size?: number;
        binary?: boolean;
        error?: string;
      };
      if (!res.ok || typeof data.content !== 'string') {
        setErr(data.error ?? 'Failed to open file.');
        return;
      }
      onSelectRepoFile?.({
        fullName: activeRepo.fullName,
        path: relPath,
        content: data.content,
        encoding: data.encoding,
        mimeType: data.mimeType,
        size: data.size,
        binary: data.binary,
      });
    } catch {
      setErr('Failed to read file from GitHub.');
    }
  }

  const toggleDir = (rel: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(rel)) next.delete(rel);
      else next.add(rel);
      try {
        localStorage.setItem(EXPANDED_DIRS_KEY, JSON.stringify([...next]));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  if (!status) return null;

  const totalFiles = tree ? countFiles(tree) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, height: '100%', minHeight: 0 }}>
      <div className="rs-group-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 0 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <Github size={11} /> repositories
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          {status.configured && (status.manageUrl || status.installUrl) && (
            <a
              href={repos.length > 0 ? (status.manageUrl || status.installUrl) : status.installUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rs-clear-ws"
              title="Add or manage GitHub repositories"
              style={{ textDecoration: 'none' }}
            >
              + add
            </a>
          )}
          <button
            type="button"
            className="rs-clear-ws"
            title="Refresh repositories"
            onClick={() => {
              memoryCache.trees.clear();
              void loadStatusAndRepos(false);
              if (activeRepo) void loadTree(activeRepo, true);
            }}
          >
            <RefreshCw size={10} />
          </button>
        </span>
      </div>

      {!status.configured ? (
        <p className="muted" style={{ fontSize: 11, margin: 0, lineHeight: 1.45 }}>
          Sign in with GitHub to browse and scan your repositories live.
        </p>
      ) : repos.length === 0 ? (
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 10,
            background: 'rgba(255,255,255,0.025)',
            border: '1px solid rgba(148,163,184,0.14)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <span className="muted" style={{ fontSize: 11.5, lineHeight: 1.4 }}>
            No repositories connected yet. Select which repos GateLoom can access.
          </span>
          <a
            href={status.installUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn"
            style={{ width: '100%', height: 32, justifyContent: 'center', fontSize: 11.5, textDecoration: 'none' }}
          >
            <Github size={13} />
            <span>Select repositories</span>
            <ExternalLink size={11} />
          </a>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minHeight: 0 }}>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <CustomSelect
                ariaLabel="Select GitHub repository"
                value={selectedSlug}
                onChange={selectRepo}
                options={repos.map((r) => ({
                  value: r.fullName,
                  label: `${r.fullName}${r.private ? ' (private)' : ''}`,
                }))}
              />
            </div>
            <a
              href={status.manageUrl || status.installUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn"
              title="Manage selected GitHub repos"
              style={{ height: 34, padding: '0 8px', borderRadius: 8, display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}
            >
              <ExternalLink size={12} />
            </a>
          </div>

          {activeRepo && tree && tree.length > 0 && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, color: 'var(--faint, #64748b)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontFamily: 'var(--font-mono)' }}>
                  <GitBranch size={11} /> {activeRepo.defaultBranch}
                </span>
                <span>{totalFiles} file{totalFiles === 1 ? '' : 's'}</span>
              </div>
              <div className="rs-search-box" style={{ marginBottom: 0 }}>
                <Search size={12} />
                <input
                  type="text"
                  value={localQuery}
                  onChange={(e) => setLocalQuery(e.target.value)}
                  placeholder="Filter files…"
                  aria-label="Filter repository files"
                />
              </div>
            </>
          )}

          {busy && <div className="muted" style={{ fontSize: 11 }}>Loading repository tree…</div>}
          {err && <div className="error-box" style={{ fontSize: 11 }}>{err}</div>}
          {tree && tree.length === 0 && !busy && !err && (
            <div className="muted" style={{ fontSize: 11.5, padding: '6px 2px' }}>
              This repository is empty (no commits yet).
            </div>
          )}
          {tree && tree.length > 0 && (
            <div className="rs-tree" style={{ flex: 1, minHeight: 0, maxHeight: 'calc(100vh - 260px)', overflowY: 'auto' }}>
              <GitHubTreeRows
                nodes={tree}
                depth={0}
                query={localQuery}
                expanded={expanded}
                activeFile={activeFile}
                onToggle={toggleDir}
                onOpenFile={(p) => void openFile(p)}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
