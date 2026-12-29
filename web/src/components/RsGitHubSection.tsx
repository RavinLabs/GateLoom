import { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, ExternalLink, FileCode2, Folder, FolderOpen, Github, RefreshCw } from 'lucide-react';
import type { WorkspaceTreeNode } from '../api.ts';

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

function authHeaders(): Record<string, string> {
  try {
    const token = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('gateloom-session-token') : null;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

function GitHubTreeRows({
  nodes,
  depth,
  query,
  expanded,
  onToggle,
  onOpenFile,
}: {
  nodes: WorkspaceTreeNode[];
  depth: number;
  query: string;
  expanded: Set<string>;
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
                <GitHubTreeRows nodes={children} depth={depth + 1} query={query} expanded={expanded} onToggle={onToggle} onOpenFile={onOpenFile} />
              )}
            </div>
          );
        }
        if (q && !node.relPath.toLowerCase().includes(q)) return null;
        return (
          <button key={node.relPath} className="rs-file-row" style={{ paddingLeft: 20 + depth * 12 }} onClick={() => onOpenFile(node.relPath)}>
            <FileCode2 size={13} className="muted" />
            <span>{node.name}</span>
          </button>
        );
      })}
    </>
  );
}

/**
 * Live GitHub App repository selector & in-memory file tree inside the Files tab.
 * Never clones repos to VPS disk — reads tree/contents on demand via short-lived App tokens.
 */
export function RsGitHubSection({
  query,
  onSelectRepoFile,
}: {
  query: string;
  onSelectRepoFile?: (file: { fullName: string; path: string; content: string }) => void;
}) {
  const [status, setStatus] = useState<GitHubAppStatus | null>(null);
  const [repos, setRepos] = useState<GitHubAppRepoItem[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string>('');
  const [tree, setTree] = useState<WorkspaceTreeNode[] | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(['.github', '.github/workflows']));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const loadStatusAndRepos = useCallback(async () => {
    try {
      const headers = authHeaders();
      const sRes = await fetch('/api/github-app/status', { headers });
      if (!sRes.ok) return;
      const sData = (await sRes.json()) as GitHubAppStatus;
      setStatus(sData);
      if (sData.installations.length > 0) {
        const rRes = await fetch('/api/github-app/repos', { headers });
        if (rRes.ok) {
          const rData = (await rRes.json()) as { repos?: GitHubAppRepoItem[] };
          const list = rData.repos ?? [];
          setRepos(list);
          if (list.length > 0 && !selectedSlug) {
            setSelectedSlug(list[0].fullName);
          }
        }
      }
    } catch {
      // silent when offline
    }
  }, [selectedSlug]);

  useEffect(() => {
    void loadStatusAndRepos();
  }, [loadStatusAndRepos]);

  const loadTree = useCallback(async (repo: GitHubAppRepoItem) => {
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
      setTree(data.tree ?? []);
    } catch {
      setErr('Could not load repository tree.');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const active = repos.find((r) => r.fullName === selectedSlug);
    if (active) void loadTree(active);
  }, [selectedSlug, repos, loadTree]);

  async function openFile(relPath: string) {
    const active = repos.find((r) => r.fullName === selectedSlug);
    if (!active) return;
    setErr(null);
    try {
      const qs = new URLSearchParams({
        owner: active.owner,
        repo: active.name,
        path: relPath,
        ref: active.defaultBranch,
        installationId: active.installationId,
      });
      const res = await fetch(`/api/github-app/file?${qs.toString()}`, { headers: authHeaders() });
      const data = (await res.json()) as { content?: string; error?: string };
      if (!res.ok || typeof data.content !== 'string') {
        setErr(data.error ?? 'Failed to open file.');
        return;
      }
      onSelectRepoFile?.({ fullName: active.fullName, path: relPath, content: data.content });
    } catch {
      setErr('Failed to read file from GitHub.');
    }
  }

  const toggleDir = (rel: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(rel)) next.delete(rel);
      else next.add(rel);
      return next;
    });
  };

  if (!status) return null;

  return (
    <div style={{ marginBottom: 10, paddingBottom: 10, borderBottom: '1px solid var(--border, rgba(148,163,184,0.14))' }}>
      <div className="rs-group-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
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
          <button type="button" className="rs-clear-ws" title="Refresh repositories" onClick={() => void loadStatusAndRepos()}>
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
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            <select
              value={selectedSlug}
              onChange={(e) => setSelectedSlug(e.target.value)}
              aria-label="Select GitHub repository"
              style={{
                flex: 1,
                minWidth: 0,
                height: 30,
                borderRadius: 8,
                background: 'rgba(0,0,0,0.28)',
                border: '1px solid rgba(148,163,184,0.2)',
                color: 'var(--text, #f8fafc)',
                fontSize: 11.5,
                padding: '0 8px',
              }}
            >
              {repos.map((r) => (
                <option key={r.id} value={r.fullName}>
                  {r.fullName}{r.private ? ' (private)' : ''}
                </option>
              ))}
            </select>
            <a
              href={status.manageUrl || status.installUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn"
              title="Manage selected GitHub repos"
              style={{ height: 30, padding: '0 8px', display: 'inline-flex', alignItems: 'center' }}
            >
              <ExternalLink size={12} />
            </a>
          </div>
          {busy && <div className="muted" style={{ fontSize: 11 }}>Loading repository tree…</div>}
          {err && <div className="error-box" style={{ fontSize: 11 }}>{err}</div>}
          {tree && tree.length === 0 && !busy && !err && (
            <div className="muted" style={{ fontSize: 11.5, padding: '6px 2px' }}>
              This repository is empty (no commits yet).
            </div>
          )}
          {tree && tree.length > 0 && (
            <div className="rs-tree" style={{ maxHeight: 260, overflowY: 'auto' }}>
              <GitHubTreeRows nodes={tree} depth={0} query={query} expanded={expanded} onToggle={toggleDir} onOpenFile={(p) => void openFile(p)} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
