import { useCallback, useEffect, useState } from 'react';
import {
  ExternalLink,
  GitBranch,
  Github,
  Lock,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { fetchOverviewStats, type OverviewStats } from '../../api/api.ts';
import { formatBytes } from './overviewUtils.ts';
import type { AppView } from '../layout/Sidebar.tsx';
import './overviewEmpty.css';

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

interface OverviewEmptyDashboardProps {
  onNavigate: (view: AppView) => void;
  onScanRepo: (repoUrl: string) => void;
  scanningRepo?: string | null;
  scanError?: string | null;
}

function authHeaders(): Record<string, string> {
  try {
    const token = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('gateloom-session-token') : null;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

export function OverviewEmptyDashboard({
  onNavigate,
  onScanRepo,
  scanningRepo,
  scanError,
}: OverviewEmptyDashboardProps) {
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [appStatus, setAppStatus] = useState<GitHubAppStatus | null>(null);
  const [repos, setRepos] = useState<GitHubAppRepoItem[]>([]);
  const [repoNotice, setRepoNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadLive = useCallback(async () => {
    setLoading(true);
    try {
      const headers = authHeaders();
      const [st, gh] = await Promise.all([
        fetchOverviewStats().catch(() => null),
        fetch('/api/github-app/status', { credentials: 'include', headers })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null) as Promise<GitHubAppStatus | null>,
      ]);
      if (st) setStats(st);
      if (gh) {
        setAppStatus(gh);
        if (gh.installations?.length) {
          const inst = gh.installations[0];
          const reposRes = await fetch(
            `/api/github-app/repos?installationId=${encodeURIComponent(inst.installationId)}`,
            { credentials: 'include', headers },
          );
          if (reposRes.ok) {
            const data = (await reposRes.json()) as { repos?: GitHubAppRepoItem[]; warning?: string };
            if (Array.isArray(data.repos)) setRepos(data.repos);
            setRepoNotice(data.warning ?? null);
          } else {
            setRepoNotice(`GitHub sync failed (HTTP ${reposRes.status}). Click Refresh to retry.`);
          }
        } else {
          setRepos([]);
          setRepoNotice(null);
        }
      } else {
        setRepoNotice('Could not reach GitHub App status. Click Refresh to retry.');
      }
    } catch {
      setRepoNotice('Could not refresh GitHub repositories. Showing last known state.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLive();
    let es: EventSource | null = null;
    try {
      const token = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('gateloom-session-token') : null;
      const url = token ? `/api/events?token=${encodeURIComponent(token)}` : '/api/events';
      es = new EventSource(url);
      const onChange = () => {
        void loadLive();
      };
      es.addEventListener('workspace:changed', onChange);
      es.addEventListener('scan:saved', onChange);
      es.addEventListener('scan:deleted', onChange);
      es.addEventListener('scans:cleared', onChange);
    } catch {
      // EventSource unavailable in non-browser environments
    }
    return () => {
      es?.close();
    };
  }, [loadLive]);

  const inst = appStatus?.installations?.[0] ?? null;

  return (
    <div className="ove-root">
      <section className="ove-hero">
        <div>
          <div className="ove-eyebrow">
            <ShieldCheck size={12} />
            <span>Live Overview</span>
            {inst && <span className="ove-pill ove-pill-ok">Connected · {inst.accountLogin}</span>}
          </div>
          <h2 className="ove-title">Ready to verify your repositories</h2>
          <p className="ove-sub">
            {inst
              ? `${repos.length} connected GitHub App repositor${repos.length === 1 ? 'y' : 'ies'} ready for cross-file CI/CD & container verification.`
              : 'Pick a repository in Composer or connect the GateLoom GitHub App to see live repos here.'}
          </p>
        </div>
        <div className="ove-actions">
          <button type="button" className="btn" onClick={() => void loadLive()} disabled={loading}>
            <RefreshCw size={13} /> Refresh
          </button>
          <button type="button" className="btn btn-primary" onClick={() => onNavigate('composer')}>
            <Sparkles size={13} /> Open Composer
          </button>
        </div>
      </section>

      <div className="ove-kpis">
        <div className="ove-kpi">
          <span className="ove-kpi-num">{stats?.totalScans ?? 0}</span>
          <span className="ove-kpi-lbl">Saved scans</span>
        </div>
        <div className="ove-kpi">
          <span className="ove-kpi-num">{repos.length}</span>
          <span className="ove-kpi-lbl">Connected GitHub repos</span>
        </div>
        <div className="ove-kpi">
          <span className="ove-kpi-num">{stats?.totalFindings ?? 0}</span>
          <span className="ove-kpi-lbl">Total findings</span>
        </div>
        <div className="ove-kpi">
          <span className="ove-kpi-num">{stats ? formatBytes(stats.storageBytes) : '—'}</span>
          <span className="ove-kpi-lbl">Workspace storage</span>
        </div>
      </div>

      <section className="ove-card">
        <div className="ove-card-head">
          <h3 className="ove-card-title">
            <Github size={15} />
            Connected GitHub Repositories
          </h3>
          {appStatus?.manageUrl && (
            <a className="btn" href={appStatus.manageUrl} target="_blank" rel="noreferrer">
              Manage access <ExternalLink size={12} />
            </a>
          )}
        </div>

        {scanError && (
          <div className="error-box" role="alert" style={{ marginTop: 0 }}>
            {scanError}
          </div>
        )}
        {repoNotice && (
          <div className="error-box" role="status" style={{ marginTop: 0, borderColor: 'rgba(251,191,36,0.35)', color: '#fbbf24' }}>
            {repoNotice}
          </div>
        )}

        {loading ? (
          <div className="ove-empty-repos">Loading live repositories from GitHub App…</div>
        ) : repos.length === 0 ? (
          <div className="ove-empty-repos">
            No repositories linked yet.{' '}
            {appStatus?.installUrl && (
              <a href={appStatus.installUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--accent)' }}>
                Connect GitHub App
              </a>
            )}
          </div>
        ) : (
          <div className="ove-repo-grid">
            {repos.map((r) => {
              const url = `https://github.com/${r.fullName}`;
              const isScanning = scanningRepo === url;
              return (
                <div key={r.id} className="ove-repo">
                  <div className="ove-repo-info">
                    <span className="ove-repo-name" title={r.fullName}>{r.fullName}</span>
                    <span className="ove-repo-meta">
                      <GitBranch size={11} /> {r.defaultBranch}
                      {r.private && (
                        <>
                          <Lock size={10} /> private
                        </>
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn"
                    disabled={Boolean(scanningRepo)}
                    onClick={() => onScanRepo(url)}
                  >
                    <Play size={12} /> {isScanning ? 'Scanning…' : 'Scan'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
