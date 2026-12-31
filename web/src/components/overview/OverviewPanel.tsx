import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileCode2,
  FileDiff,
  GitBranch,
  Github,
  Globe,
  HardDrive,
  Link2,
  Lock,
  PieChart,
  Play,
  Plug,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import {
  fetchGitHubActivity,
  fetchOverviewStats,
  type GitHubActivity,
  type OverviewStats,
  type ScanListItem,
  type ScanRun,
} from '../../api/api.ts';
import { AgentSwarmPanel } from '../composer/AgentSwarmPanel.tsx';
import { OverviewDonutCard, OverviewSeverityCard, OverviewTrendCard } from './OverviewCharts.tsx';
import { OverviewActivityRow, OverviewArtifactsCard, OverviewMonthCard } from './OverviewSideCards.tsx';
import { formatBytes, formatMonthRange, HEAT_COLORS, relativeTime, shortSource } from './overviewUtils.ts';
import { ChainList } from '../security/ChainList.tsx';
import { CATEGORY_META, categoryForFileKind, categoryForRuleId, type UiScanCategory } from './scanCategories.ts';
import type { AppView } from '../layout/Sidebar.tsx';
import './overviewPanel.css';
interface GitHubAppRepoItem {
  id: number;
  fullName: string;
  defaultBranch: string;
  private: boolean;
  installationId: string;
}
interface OverviewPanelProps {
  run: ScanRun;
  history: ScanListItem[];
  onNavigate: (view: AppView) => void;
  onPreviewFile: (path: string) => void;
  onOpenScan: (id: string) => void;
  onScanRepo?: (repoUrl: string) => void;
  scanningRepo?: string | null;
  scanError?: string | null;
}
export function OverviewPanel({ run, history, onNavigate, onPreviewFile, onOpenScan, onScanRepo, scanningRepo, scanError }: OverviewPanelProps) {
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [activity, setActivity] = useState<GitHubActivity | null>(null);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [ghApp, setGhApp] = useState<{ connected: boolean; login?: string; slug?: string } | null>(null);
  const [appRepos, setAppRepos] = useState<GitHubAppRepoItem[]>([]);
  const [repoFilter, setRepoFilter] = useState<'all' | 'private' | 'public'>('all');
  useEffect(() => {
    let activityBlocked = false;
    const refreshLive = () => {
      const token = (() => {
        try {
          return typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('gateloom-session-token') : null;
        } catch {
          return null;
        }
      })();
      const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
      fetchOverviewStats().then(setStats).catch(() => {});
      fetch('/api/github-app/status', { credentials: 'include', headers })
        .then((r) => (r.ok ? r.json() : null))
        .then((s: { slug?: string; installations?: Array<{ installationId: string; accountLogin: string }> } | null) => {
          if (!s) return;
          const inst = s.installations?.[0];
          setGhApp({ connected: Boolean(inst), login: inst?.accountLogin, slug: s.slug });
          if (inst?.installationId) {
            fetch(`/api/github-app/repos?installationId=${encodeURIComponent(inst.installationId)}`, { credentials: 'include', headers })
              .then((rr) => (rr.ok ? rr.json() : null))
              .then((data: { repos?: GitHubAppRepoItem[] } | null) => {
                if (Array.isArray(data?.repos)) setAppRepos(data.repos);
              })
              .catch(() => {});
          } else {
            setAppRepos([]);
          }
        })
        .catch(() => {});
      const hasGhHeaderToken = (() => {
        try {
          return Boolean(typeof sessionStorage !== 'undefined' && sessionStorage.getItem('gateloom-github-token'));
        } catch {
          return false;
        }
      })();
      if (hasGhHeaderToken && !activityBlocked) {
        fetchGitHubActivity()
          .then((a) => {
            setActivity(a);
            setActivityError(null);
          })
          .catch((err: unknown) => {
            const msg = err instanceof Error ? err.message : '';
            if (msg.includes('401') || msg.toLowerCase().includes('connect github')) {
              activityBlocked = true;
            }
            setActivity(null);
            setActivityError(null);
          });
      }
    };
    refreshLive();
    let es: EventSource | null = null;
    try {
      const token = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('gateloom-session-token') : null;
      const url = token ? `/api/events?token=${encodeURIComponent(token)}` : '/api/events';
      es = new EventSource(url);
      es.addEventListener('workspace:changed', refreshLive);
      es.addEventListener('scan:saved', refreshLive);
      es.addEventListener('scan:deleted', refreshLive);
      es.addEventListener('scans:cleared', refreshLive);
    } catch {
      // EventSource unavailable in tests/SSR
    }
    return () => {
      es?.close();
    };
  }, [run.id, history.length]);
  const s = run.summary;
  const activeChains = Math.max(0, s.crossFileChains - s.mitigatedChains);
  const sevCounts = {
    critical: run.findings.filter((f) => f.severity === 'critical' && f.status !== 'suppressed_context').length,
    high: run.findings.filter((f) => f.severity === 'high' && f.status !== 'suppressed_context').length,
    medium: run.findings.filter((f) => f.severity === 'medium' && f.status !== 'suppressed_context').length,
    low: run.findings.filter((f) => f.severity === 'low' && f.status !== 'suppressed_context').length,
  };
  const activeSevTotal = Math.max(1, sevCounts.critical + sevCounts.high + sevCounts.medium + sevCounts.low);
  const recentScans = history.slice(0, 5);
  const storagePct = stats ? Math.min(100, (stats.totalScans / Math.max(1, stats.maxStoredScans)) * 100) : 0;
  const hasToken = Boolean(typeof window !== 'undefined' && sessionStorage.getItem('gateloom-github-token'));
  const ghConnected = Boolean(ghApp?.connected || hasToken || activity);
  return (
    <div className="ov-root">
      {/* Header strip */}
      <section className="ov-hero">
        <div className="ov-hero-left">
          <div className="ov-eyebrow">
            <ShieldCheck size={13} />
            <span>SCAN {run.id}</span>
            <span>·</span>
            <span>{run.llmMode}</span>
            <span>·</span>
            <span>{new Date(run.createdAt).toLocaleString()}</span>
          </div>
          <h2 className="ov-source" title={run.sourceRef}>{run.sourceRef}</h2>
        </div>
        <div className="ov-hero-actions">
          <button className="btn" onClick={() => onNavigate('graph')}>
            <GitBranch size={13} /> Graph
          </button>
          <a className="btn" href={`/api/scans/${run.id}/diff`} download>
            <Download size={13} /> git diff
          </a>
          <a className="btn" href={`/api/scans/${run.id}/audit`} download>
            <Download size={13} /> audit.json
          </a>
        </div>
      </section>
      {/* Accurate status-aware KPI strip */}
      <section className="ov-kpis">
        <div className="ov-kpi">
          <div className="ov-kpi-val">{s.totalFiles}</div>
          <div className="ov-kpi-lbl">Files Scanned</div>
        </div>
        <div className="ov-kpi">
          <div className={`ov-kpi-val ${activeChains > 0 ? 'red' : s.crossFileChains > 0 ? 'green' : ''}`}>
            {s.crossFileChains}
          </div>
          <div className="ov-kpi-lbl">
            Cross-File Chains · {s.crossFileChains === 0 ? 'none' : `${s.mitigatedChains} mitigated`}
          </div>
        </div>
        <div className="ov-kpi">
          <div className={`ov-kpi-val ${s.fixedVerified > 0 ? 'green' : ''}`}>{s.fixedVerified}</div>
          <div className="ov-kpi-lbl">Fixed &amp; Re-Verified</div>
        </div>
        <div className="ov-kpi">
          <div className={`ov-kpi-val ${s.manualReview > 0 ? 'amber' : ''}`}>{s.manualReview}</div>
          <div className="ov-kpi-lbl">Manual Review</div>
        </div>
        <div className="ov-kpi">
          <div className="ov-kpi-val">{s.suppressedByContext}</div>
          <div className="ov-kpi-lbl">Context Exceptions</div>
        </div>
        <div className="ov-kpi">
          <div className={`ov-kpi-val ${run.auditChainValid ? 'green' : 'red'}`}>
            {run.auditChainValid ? 'VALID' : 'BROKEN'}
          </div>
          <div className="ov-kpi-lbl">SHA-256 Audit Chain</div>
        </div>
      </section>
      {/* Detected 8-category stack breakdown */}
      {(() => {
        const byCat = new Map<UiScanCategory, { files: number; findings: number }>();
        for (const f of run.files) {
          const cat = categoryForFileKind(f.kind);
          const cur = byCat.get(cat) ?? { files: 0, findings: 0 };
          cur.files += 1;
          byCat.set(cat, cur);
        }
        for (const fn of run.findings) {
          if (fn.status === 'suppressed_context') continue;
          const cat = categoryForRuleId(fn.ruleId);
          const cur = byCat.get(cat) ?? { files: 0, findings: 0 };
          cur.findings += 1;
          byCat.set(cat, cur);
        }
        const entries = Array.from(byCat.entries());
        if (entries.length === 0) return null;
        return (
          <section className="ov-cat-strip" aria-label="Detected configuration categories" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {entries.map(([cat, info]) => {
              const meta = CATEGORY_META[cat];
              return (
                <span
                  key={cat}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 10px',
                    borderRadius: 8,
                    fontSize: 11,
                    border: `1px solid ${meta.color}44`,
                    background: `${meta.color}14`,
                    color: 'var(--text)',
                  }}
                >
                  <span style={{ width: 6, height: 6, borderRadius: 99, background: meta.color }} />
                  <strong>{meta.short}</strong>
                  <span className="muted">{info.files}f · {info.findings}</span>
                </span>
              );
            })}
          </section>
        );
      })()}
      {/* Honest scope notice + visible Coverage / Blind Spots badge */}
      {(() => {
        const covLine = s.checksPerformed.find((c) => c.startsWith('Repository coverage:'));
        return (
          <div className="ov-notice" style={{ flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <span style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 8, flex: '1 1 280px' }}>
              <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{s.disclaimer}</span>
            </span>
            {covLine && (
              <div
                title={covLine}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 6,
                  maxWidth: '100%',
                  minWidth: 0,
                }}
              >
                {covLine
                  .replace(/^Repository coverage:\s*/, '')
                  .split(/\s*·\s*/)
                  .filter(Boolean)
                  .map((part) => (
                    <span
                      key={part}
                      style={{
                        fontSize: 11,
                        fontFamily: 'var(--font-mono)',
                        padding: '3px 9px',
                        borderRadius: 999,
                        border: '1px solid rgba(56,189,248,0.35)',
                        background: 'rgba(56,189,248,0.1)',
                        color: '#7dd3fc',
                        maxWidth: '100%',
                        overflowWrap: 'anywhere',
                      }}
                    >
                      {part}
                    </span>
                  ))}
              </div>
            )}
          </div>
        );
      })()}
      {/* Always-visible Connected GitHub Repositories switcher */}
      {appRepos.length > 0 && (() => {
        const privateCount = appRepos.filter((r) => r.private).length;
        const publicCount = appRepos.length - privateCount;
        const filteredRepos =
          repoFilter === 'private'
            ? appRepos.filter((r) => r.private)
            : repoFilter === 'public'
              ? appRepos.filter((r) => !r.private)
              : appRepos;
        const scannedCount = appRepos.filter((r) => {
          const url = `https://github.com/${r.fullName}`.toLowerCase();
          return history.some((h) => h.sourceRef.replace(/\.git$/i, '').replace(/\/$/, '').toLowerCase() === url);
        }).length;
        return (
          <section className="card ov-card" aria-label="Connected GitHub Repositories">
            <div className="ov-card-head" style={{ flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0 }}><Github size={14} /> Connected GitHub Repositories ({appRepos.length})</h3>
                <span className="ov-chip-muted">{publicCount} public · {privateCount} private · {scannedCount} scanned</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                {(['all', 'private', 'public'] as const).map((tab) => {
                  const active = repoFilter === tab;
                  const label = tab === 'all' ? `All (${appRepos.length})` : tab === 'private' ? `Private (${privateCount})` : `Public (${publicCount})`;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setRepoFilter(tab)}
                      style={{
                        padding: '3px 8px',
                        borderRadius: 6,
                        fontSize: 11,
                        cursor: 'pointer',
                        border: `1px solid ${active ? 'rgba(56,189,248,0.55)' : 'var(--border)'}`,
                        background: active ? 'rgba(56,189,248,0.14)' : 'transparent',
                        color: active ? 'var(--text)' : 'var(--muted)',
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
            {scanError && (
              <div className="ov-notice" style={{ marginTop: 0 }}>
                <AlertTriangle size={14} />
                <span>{scanError}</span>
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 8 }}>
              {filteredRepos.map((repo) => {
                const repoUrl = `https://github.com/${repo.fullName}`;
                const match = history.find(
                  (h) => h.sourceRef.replace(/\.git$/i, '').replace(/\/$/, '').toLowerCase() === repoUrl.toLowerCase(),
                );
                const isScanning = scanningRepo === repoUrl;
                const isActive = run.sourceRef.replace(/\.git$/i, '').replace(/\/$/, '').toLowerCase() === repoUrl.toLowerCase();
                const findings = match?.summary.totalFindings ?? 0;
                return (
                  <div
                    key={repo.id}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 7,
                      padding: '10px 12px',
                      borderRadius: 8,
                      border: `1px solid ${isActive ? 'rgba(56,189,248,0.55)' : 'var(--border)'}`,
                      background: isActive ? 'rgba(56,189,248,0.08)' : 'rgba(255,255,255,0.02)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => (match ? onOpenScan(match.id) : onScanRepo?.(repoUrl))}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        width: '100%',
                        minWidth: 0,
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                        cursor: 'pointer',
                        textAlign: 'left',
                        color: 'inherit',
                      }}
                      title={match ? `View scan for ${repo.fullName}` : `Scan ${repo.fullName}`}
                    >
                      <span style={{ fontSize: 12.5, fontWeight: 600, maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {repo.fullName}
                      </span>
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 10.5, color: 'var(--muted)', minWidth: 0 }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            padding: '1px 6px',
                            borderRadius: 5,
                            border: `1px solid ${repo.private ? 'rgba(251,191,36,0.35)' : 'rgba(56,189,248,0.3)'}`,
                            background: repo.private ? 'rgba(251,191,36,0.08)' : 'rgba(56,189,248,0.08)',
                            color: repo.private ? '#fbbf24' : '#38bdf8',
                            fontWeight: 500,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {repo.private ? <Lock size={9} /> : <Globe size={9} />}
                          {repo.private ? 'Private' : 'Public'}
                        </span>
                        <span style={{ opacity: 0.75, whiteSpace: 'nowrap' }}>{repo.defaultBranch}</span>
                        {match ? (
                          <span className={findings > 0 ? 'amber' : 'green'} style={{ whiteSpace: 'nowrap' }}>
                            · {findings === 0 ? 'Clean' : `${findings} finding${findings === 1 ? '' : 's'}`}
                          </span>
                        ) : (
                          <span style={{ whiteSpace: 'nowrap' }}>· Not scanned</span>
                        )}
                      </span>
                      {onScanRepo && (
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '4px 9px', fontSize: 11, flexShrink: 0 }}
                          disabled={Boolean(scanningRepo)}
                          onClick={() => onScanRepo(repoUrl)}
                          title={match ? `Re-scan ${repo.fullName}` : `Scan ${repo.fullName}`}
                        >
                          {isScanning ? <RefreshCw size={11} className="spin" /> : match ? <RefreshCw size={11} /> : <Play size={11} />}
                          {match ? 'Re-scan' : 'Scan'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })()}
      <OverviewActivityRow
        activity={activity}
        activityError={activityError}
        stats={stats}
        ghConnected={ghConnected}
        ghLogin={ghApp?.login}
        recentScans={recentScans}
        historyCount={history.length}
        runId={run.id}
        onNavigate={onNavigate}
        onOpenScan={onOpenScan}
      />
      <div className="ov-grid-dash-3">
        <OverviewDonutCard run={run} />
        <OverviewArtifactsCard stats={stats} history={history} storagePct={storagePct} />
        <OverviewMonthCard stats={stats} ghConnected={ghConnected} ghLogin={ghApp?.login} hasToken={hasToken} />
      </div>
      <OverviewTrendCard stats={stats} />
      <OverviewSeverityCard run={run} />
      {/* Scanned Files Table */}
      <section className="card ov-card">
        <div className="ov-card-head">
          <h3><FileCode2 size={14} /> Scanned Files ({run.files.length})</h3>
          <button className="ov-link-btn" onClick={() => onNavigate('findings')}>
            All findings <ArrowRight size={12} />
          </button>
        </div>
        <div className="ov-files">
          {run.files.map((f) => {
            const count = run.findings.filter((x) => x.filePath === f.path).length;
            const fixed = run.findings.filter((x) => x.filePath === f.path && x.status === 'fixed_verified').length;
            const catMeta = CATEGORY_META[categoryForFileKind(f.kind)];
            return (
              <button key={f.path} className="ov-file-row" onClick={() => onPreviewFile(f.path)}>
                <span
                  className="ov-file-kind"
                  style={{
                    borderColor: `${catMeta.color}44`,
                    background: `${catMeta.color}14`,
                    color: catMeta.color,
                  }}
                >
                  {catMeta.short}
                </span>
                <code className="ov-file-path">{f.path}</code>
                <span className={`ov-file-syntax ${f.syntaxValid ? 'green' : 'red'}`}>
                  {f.syntaxValid ? <><CheckCircle2 size={11} /> parsed</> : 'syntax error'}
                </span>
                <span className={`ov-file-meta ${count === 0 ? 'green' : fixed === count ? 'green' : 'amber'}`}>
                  {count === 0
                    ? 'Clean'
                    : `${count} finding${count === 1 ? '' : 's'}${fixed > 0 ? ` · ${fixed} fixed` : ''}`}
                </span>
              </button>
            );
          })}
        </div>
      </section>
      {/* Cross-file chains & Agent execution tree */}
      {run.chains.length === 0 ? (
        <section className="card ov-card">
          <h3><Link2 size={14} /> Cross-File Risk Chains</h3>
          <p className="muted" style={{ margin: 0 }}>
            No cross-file chains matched across these files. (Inspect individual rules in Findings.)
          </p>
        </section>
      ) : (
        <ChainList run={run} />
      )}
      <AgentSwarmPanel agents={run.agents ?? []} />
    </div>
  );
}
