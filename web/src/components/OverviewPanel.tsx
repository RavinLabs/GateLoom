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
  fetchGhStatus,
  fetchGitHubActivity,
  fetchOverviewStats,
  type GitHubActivity,
  type OverviewStats,
  type ScanListItem,
  type ScanRun,
} from '../api.ts';
import { AgentSwarmPanel } from './AgentSwarmPanel.tsx';
import { ChainList } from './ChainList.tsx';
import type { AppView } from './Sidebar.tsx';
import './overviewPanel.css';

interface OverviewPanelProps {
  run: ScanRun;
  history: ScanListItem[];
  onNavigate: (view: AppView) => void;
  onPreviewFile: (path: string) => void;
  onOpenScan: (id: string) => void;
}

function relativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diffMs / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function shortSource(src: string): string {
  return src.replace(/^https:\/\/github\.com\//, '').replace(/^local:/, '');
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatMonthRange(from: string, to: string): string {
  if (!from || !to) return '';
  const fmt = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  return `${fmt(from)} – ${fmt(to)}`;
}

const HEAT_COLORS = ['#181d25', '#0c4a6e', '#0284c7', '#38bdf8', '#7dd3fc'];

export function OverviewPanel({ run, history, onNavigate, onPreviewFile, onOpenScan }: OverviewPanelProps) {
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [activity, setActivity] = useState<GitHubActivity | null>(null);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [ghStatus, setGhStatus] = useState<{ authenticated: boolean; login?: string } | null>(null);

  useEffect(() => {
    fetchOverviewStats().then(setStats).catch(() => {});
    fetchGhStatus().then((s) => setGhStatus({ authenticated: s.authenticated, login: s.login })).catch(() => {});
    fetchGitHubActivity()
      .then((a) => {
        setActivity(a);
        setActivityError(null);
      })
      .catch((e) => {
        setActivity(null);
        setActivityError(e instanceof Error ? e.message : 'Connect GitHub to see activity.');
      });
  }, [run.id]);

  const s = run.summary;
  const activeChains = Math.max(0, s.crossFileChains - s.mitigatedChains);

  const sevCounts = {
    critical: run.findings.filter((f) => f.severity === 'critical' && f.status !== 'suppressed_context').length,
    high: run.findings.filter((f) => f.severity === 'high' && f.status !== 'suppressed_context').length,
    medium: run.findings.filter((f) => f.severity === 'medium' && f.status !== 'suppressed_context').length,
    low: run.findings.filter((f) => f.severity === 'low' && f.status !== 'suppressed_context').length,
  };
  const activeSevTotal = Math.max(1, sevCounts.critical + sevCounts.high + sevCounts.medium + sevCounts.low);

  // Donut SVG math (circumference = 2 * pi * 42)
  const r = 42;
  const circ = 2 * Math.PI * r;
  const donutSegments = [
    { label: 'Verified Fix', value: s.fixedVerified, color: '#4ade80' },
    { label: 'Manual Review', value: s.manualReview, color: '#fbbf24' },
    { label: 'Context Rule', value: s.suppressedByContext, color: '#64748b' },
    { label: 'Open', value: s.openFindings, color: '#f87171' },
  ];
  const donutTotal = Math.max(1, donutSegments.reduce((acc, x) => acc + x.value, 0));
  let offsetAcc = 0;
  const renderedArcs = donutSegments
    .filter((seg) => seg.value > 0)
    .map((seg) => {
      const len = (seg.value / donutTotal) * circ;
      const arc = (
        <circle
          key={seg.label}
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke={seg.color}
          strokeWidth="12"
          strokeDasharray={`${len} ${circ - len}`}
          strokeDashoffset={-offsetAcc}
          transform="rotate(-90 60 60)"
        >
          <title>{seg.label}: {seg.value}</title>
        </circle>
      );
      offsetAcc += len;
      return arc;
    });

  // Trend SVG chart math
  const trend = stats?.trend ?? [];
  const tW = 680;
  const tH = 170;
  const padL = 30;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const plotW = tW - padL - padR;
  const plotH = tH - padT - padB;
  const maxTrendY = Math.max(2, ...trend.flatMap((p) => [p.findings, p.fixed]));
  const xAt = (i: number) => (trend.length <= 1 ? padL + plotW / 2 : padL + (i / (trend.length - 1)) * plotW);
  const yAt = (v: number) => padT + plotH - (v / maxTrendY) * plotH;
  const findingsLine = trend.map((p, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yAt(p.findings).toFixed(1)}`).join(' ');
  const fixedLine = trend.map((p, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yAt(p.fixed).toFixed(1)}`).join(' ');
  const findingsArea = trend.length > 0
    ? `${findingsLine} L${xAt(trend.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)} L${xAt(0).toFixed(1)},${(padT + plotH).toFixed(1)} Z`
    : '';
  const fixedArea = trend.length > 0
    ? `${fixedLine} L${xAt(trend.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)} L${xAt(0).toFixed(1)},${(padT + plotH).toFixed(1)} Z`
    : '';

  const recentScans = history.slice(0, 5);
  const storagePct = stats ? Math.min(100, (stats.totalScans / Math.max(1, stats.maxStoredScans)) * 100) : 0;
  const hasToken = Boolean(typeof window !== 'undefined' && sessionStorage.getItem('gateloom-github-token'));
  const ghConnected = Boolean(ghStatus?.authenticated || hasToken || activity);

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

      {/* Honest scope notice */}
      <div className="ov-notice">
        <AlertTriangle size={15} />
        <span>{s.disclaimer}</span>
      </div>

      {/* Row 1: Real GitHub Activity Heatmap + Recent Scans */}
      <div className="ov-grid-dash-2">
        <section className="card ov-card">
          <div className="ov-card-head">
            <h3><Activity size={14} /> GitHub Activity {activity ? `(@${activity.login})` : ''}</h3>
            {activity && <span className="ov-chip-muted">{formatMonthRange(activity.from, activity.to)}</span>}
          </div>
          {activity ? (
            <>
              <div className="ov-heatmap" role="img" aria-label={`GitHub contributions for ${activity.login}`}>
                {activity.weeks.map((week, wi) => (
                  <div key={wi} className="ov-heat-col">
                    {week.map((day) => (
                      <span
                        key={day.date}
                        className="ov-heat-cell"
                        style={{ background: HEAT_COLORS[day.level] }}
                        title={`${day.date}: ${day.count} contribution${day.count === 1 ? '' : 's'}`}
                      />
                    ))}
                  </div>
                ))}
              </div>
              <div className="ov-card-foot">
                <span>
                  <b>{activity.totalContributions.toLocaleString()}</b> contributions in the last year
                </span>
                <span className="ov-heat-scale">
                  Less
                  {HEAT_COLORS.map((c) => (
                    <i key={c} style={{ background: c }} />
                  ))}
                  More
                </span>
              </div>
            </>
          ) : (
            <div className="ov-empty-box">
              <p className="muted" style={{ margin: 0 }}>
                {activityError ?? 'Connect GitHub to display your real contribution heatmap.'}
              </p>
              <button className="ov-link-btn" onClick={() => onNavigate('settings')}>
                Open Settings <ArrowRight size={12} />
              </button>
            </div>
          )}
        </section>

        <section className="card ov-card">
          <div className="ov-card-head">
            <h3><Clock size={14} /> Recent Scans</h3>
            {history.length > 5 && (
              <span className="ov-chip-muted">{history.length - 5} more</span>
            )}
          </div>
          {recentScans.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>No saved scans yet.</p>
          ) : (
            <div className="ov-recent-list">
              {recentScans.map((item) => (
                <button
                  key={item.id}
                  className={`ov-recent-row ${item.id === run.id ? 'active' : ''}`}
                  onClick={() => onOpenScan(item.id)}
                >
                  <span className="ov-recent-dot" />
                  <span className="ov-recent-name" title={item.sourceRef}>
                    {shortSource(item.sourceRef)}
                  </span>
                  <span className="ov-recent-meta">
                    {item.summary.totalFindings}f/{item.summary.fixedVerified}✓
                  </span>
                  <span className="ov-recent-time">{relativeTime(item.createdAt)}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Row 2: Findings Donut + Artifacts & Storage + This Month & Connected Services */}
      <div className="ov-grid-dash-3">
        <section className="card ov-card">
          <h3><PieChart size={14} /> Findings Breakdown</h3>
          <div className="ov-donut-wrap">
            <svg viewBox="0 0 120 120" className="ov-donut-svg" aria-label="Findings breakdown donut chart">
              <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="12" />
              {renderedArcs}
              <text x="60" y="57" textAnchor="middle" className="ov-donut-num">{s.totalFindings}</text>
              <text x="60" y="72" textAnchor="middle" className="ov-donut-lbl">findings</text>
            </svg>
            <div className="ov-donut-legend">
              {donutSegments.map((seg) => (
                <div key={seg.label} className="ov-donut-row">
                  <i style={{ background: seg.color }} />
                  <span>{seg.label}</span>
                  <b>{seg.value}</b>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="card ov-card">
          <div className="ov-card-head">
            <h3><HardDrive size={14} /> Artifacts &amp; Storage</h3>
            <span className="ov-chip-muted">{stats ? formatBytes(stats.storageBytes) : '—'}</span>
          </div>
          <div className="ov-storage-meter">
            <div className="ov-storage-top">
              <span><b>{stats?.totalScans ?? history.length}</b> / {stats?.maxStoredScans ?? 30} scans</span>
              <span className="ov-chip-muted">{Math.round(storagePct)}%</span>
            </div>
            <div className="ov-meter-track">
              <div className="ov-meter-fill" style={{ width: `${storagePct}%` }} />
            </div>
          </div>
          <div className="ov-artifact-list">
            {history.slice(0, 3).map((item) => (
              <div key={item.id} className="ov-artifact-row">
                <FileDiff size={13} />
                <span className="ov-artifact-name" title={item.sourceRef}>
                  {item.id}.diff
                </span>
                <a className="ov-artifact-dl" href={`/api/scans/${item.id}/diff`} download>diff</a>
                <a className="ov-artifact-dl" href={`/api/scans/${item.id}/audit`} download>audit</a>
              </div>
            ))}
          </div>
        </section>

        <section className="card ov-card">
          <h3><Calendar size={14} /> This Month</h3>
          <div className="ov-month-grid">
            <div className="ov-month-stat">
              <span className="ov-month-lbl">Scans</span>
              <span className="ov-month-val">{stats?.thisMonthScans ?? '—'}</span>
            </div>
            <div className="ov-month-stat">
              <span className="ov-month-lbl">Findings</span>
              <span className="ov-month-val">{stats?.monthFindings ?? '—'}</span>
            </div>
            <div className="ov-month-stat">
              <span className="ov-month-lbl">Verified fixes</span>
              <span className="ov-month-val green">{stats?.monthFixed ?? '—'}</span>
            </div>
          </div>
          <div className="ov-services">
            <div className="ov-service-pill">
              <Plug size={12} />
              <span>GitHub</span>
              <b className={ghConnected ? 'green' : 'amber'}>
                {ghStatus?.login ? `@${ghStatus.login}` : hasToken ? 'token' : 'off'}
              </b>
            </div>
            <div className="ov-service-pill">
              <Plug size={12} />
              <span>MCP</span>
              <b className={stats?.mcp.enabled ? 'green' : 'amber'}>
                {stats?.mcp.endpoint ?? '/mcp'} · {stats?.mcp.auth === 'bearer-required' ? 'auth' : 'open'}
              </b>
            </div>
          </div>
        </section>
      </div>

      {/* Row 3: Real Scan Trend Area/Line Chart */}
      <section className="card ov-card">
        <div className="ov-card-head">
          <h3><TrendingUp size={14} /> Scan Trend (last {trend.length} runs)</h3>
          <div className="ov-trend-legend">
            <span><i style={{ background: '#38bdf8' }} /> Findings</span>
            <span><i style={{ background: '#4ade80' }} /> Verified fixes</span>
          </div>
        </div>
        {trend.length < 2 ? (
          <p className="muted" style={{ margin: 0 }}>Run at least 2 scans to visualize the trend over time.</p>
        ) : (
          <svg viewBox={`0 0 ${tW} ${tH}`} className="ov-trend-svg" role="img" aria-label="Scan findings and verified fixes trend chart">
            <defs>
              <linearGradient id="ovGradFindings" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.01" />
              </linearGradient>
              <linearGradient id="ovGradFixed" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4ade80" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#4ade80" stopOpacity="0.01" />
              </linearGradient>
            </defs>
            {[0, 0.5, 1].map((t) => {
              const y = padT + plotH * (1 - t);
              const val = Math.round(maxTrendY * t);
              return (
                <g key={t}>
                  <line x1={padL} y1={y} x2={tW - padR} y2={y} stroke="rgba(255,255,255,0.07)" strokeDasharray="3 4" />
                  <text x={padL - 6} y={y + 3} textAnchor="end" className="ov-axis-txt">{val}</text>
                </g>
              );
            })}
            <path d={findingsArea} fill="url(#ovGradFindings)" />
            <path d={fixedArea} fill="url(#ovGradFixed)" />
            <path d={findingsLine} fill="none" stroke="#38bdf8" strokeWidth="2" strokeLinejoin="round" />
            <path d={fixedLine} fill="none" stroke="#4ade80" strokeWidth="2" strokeLinejoin="round" />
            {trend.map((p, i) => (
              <g key={p.id}>
                <circle cx={xAt(i)} cy={yAt(p.findings)} r="3.2" fill="#38bdf8">
                  <title>{p.label} ({new Date(p.createdAt).toLocaleDateString()}): {p.findings} findings, {p.fixed} fixed</title>
                </circle>
                <circle cx={xAt(i)} cy={yAt(p.fixed)} r="2.8" fill="#4ade80">
                  <title>{p.label}: {p.fixed} verified fixes</title>
                </circle>
              </g>
            ))}
            <text x={padL} y={tH - 6} className="ov-axis-txt">
              {new Date(trend[0].createdAt).toLocaleDateString()}
            </text>
            <text x={tW - padR} y={tH - 6} textAnchor="end" className="ov-axis-txt">
              {new Date(trend[trend.length - 1].createdAt).toLocaleDateString()}
            </text>
          </svg>
        )}
      </section>

      {/* Severity bar */}
      <section className="card ov-card">
        <h3>Severity Distribution (non-suppressed)</h3>
        <div className="ov-bar">
          {sevCounts.critical > 0 && <span style={{ width: `${(sevCounts.critical / activeSevTotal) * 100}%`, background: '#f87171' }} />}
          {sevCounts.high > 0 && <span style={{ width: `${(sevCounts.high / activeSevTotal) * 100}%`, background: '#fb923c' }} />}
          {sevCounts.medium > 0 && <span style={{ width: `${(sevCounts.medium / activeSevTotal) * 100}%`, background: '#fbbf24' }} />}
          {sevCounts.low > 0 && <span style={{ width: `${(sevCounts.low / activeSevTotal) * 100}%`, background: '#94a3b8' }} />}
        </div>
        <div className="ov-legend">
          <span><i style={{ background: '#f87171' }} /> Critical <b>{sevCounts.critical}</b></span>
          <span><i style={{ background: '#fb923c' }} /> High <b>{sevCounts.high}</b></span>
          <span><i style={{ background: '#fbbf24' }} /> Medium <b>{sevCounts.medium}</b></span>
          <span><i style={{ background: '#94a3b8' }} /> Low <b>{sevCounts.low}</b></span>
        </div>
      </section>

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
