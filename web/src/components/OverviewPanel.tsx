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
  HardDrive,
  Link2,
  PieChart,
  Plug,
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
} from '../api.ts';
import { AgentSwarmPanel } from './AgentSwarmPanel.tsx';
import { OverviewDonutCard, OverviewSeverityCard, OverviewTrendCard } from './OverviewCharts.tsx';
import { OverviewActivityRow, OverviewArtifactsCard, OverviewMonthCard } from './OverviewSideCards.tsx';
import { formatBytes, formatMonthRange, HEAT_COLORS, relativeTime, shortSource } from './overviewUtils.ts';
import { ChainList } from './ChainList.tsx';
import { CATEGORY_META, categoryForFileKind, categoryForRuleId, type UiScanCategory } from './scanCategories.ts';
import type { AppView } from './Sidebar.tsx';
import './overviewPanel.css';
interface OverviewPanelProps {
  run: ScanRun;
  history: ScanListItem[];
  onNavigate: (view: AppView) => void;
  onPreviewFile: (path: string) => void;
  onOpenScan: (id: string) => void;
}
export function OverviewPanel({ run, history, onNavigate, onPreviewFile, onOpenScan }: OverviewPanelProps) {
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [activity, setActivity] = useState<GitHubActivity | null>(null);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [ghApp, setGhApp] = useState<{ connected: boolean; login?: string; slug?: string } | null>(null);
  useEffect(() => {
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
      fetch('/api/github-app/status', { headers })
        .then((r) => (r.ok ? r.json() : null))
        .then((s: { slug?: string; installations?: Array<{ accountLogin: string }> } | null) => {
          const inst = s?.installations?.[0];
          setGhApp({ connected: Boolean(inst), login: inst?.accountLogin, slug: s?.slug });
        })
        .catch(() => setGhApp({ connected: false }));
      fetchGitHubActivity()
        .then((a) => {
          setActivity(a);
          setActivityError(null);
        })
        .catch(() => {
          setActivity(null);
          setActivityError(null);
        });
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
      {/* Honest scope notice */}
      <div className="ov-notice">
        <AlertTriangle size={15} />
        <span>{s.disclaimer}</span>
      </div>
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
            return (
              <button key={f.path} className="ov-file-row" onClick={() => onPreviewFile(f.path)}>
                <span className="ov-file-kind">{f.kind}</span>
                <code className="ov-file-path">{f.path}</code>
                <span className={`ov-file-syntax ${f.syntaxValid ? 'green' : 'red'}`}>
                  {f.syntaxValid ? <><CheckCircle2 size={11} /> parsed</> : 'syntax error'}
                </span>
                <span className="ov-file-meta">
                  {count} finding(s){fixed > 0 ? ` · ${fixed} fixed` : ''}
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
