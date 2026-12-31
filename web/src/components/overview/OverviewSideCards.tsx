import { Activity, ArrowRight, Calendar, Clock, FileDiff, HardDrive, Plug } from 'lucide-react';
import type { GitHubActivity, OverviewStats, ScanListItem, ScanRun } from '../../api/api.ts';
import { formatBytes, formatMonthRange, HEAT_COLORS, relativeTime, shortSource } from './overviewUtils.ts';
import './overviewCharts.css';
export function OverviewArtifactsCard({ stats, history, storagePct }: { stats: OverviewStats | null; history: ScanListItem[]; storagePct: number }) {
  return (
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
  );
}
export function OverviewMonthCard({ stats, ghConnected, ghLogin, hasToken }: { stats: OverviewStats | null; ghConnected: boolean; ghLogin?: string; hasToken: boolean }) {
  return (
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
                {ghLogin ? `@${ghLogin}` : hasToken ? 'token' : 'off'}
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
  );
}
export function OverviewActivityRow({
  activity,
  activityError,
  stats,
  ghConnected,
  ghLogin,
  recentScans,
  historyCount,
  runId,
  onNavigate,
  onOpenScan,
}: {
  activity: GitHubActivity | null;
  activityError: string | null;
  stats?: OverviewStats | null;
  ghConnected?: boolean;
  ghLogin?: string;
  recentScans: ScanListItem[];
  historyCount: number;
  runId: string;
  onNavigate: (view: 'settings') => void;
  onOpenScan: (id: string) => void;
}) {
  const trendPoints = stats?.trend ?? [];
  const maxTrend = Math.max(1, ...trendPoints.map((d) => d.findings));
  const showScanChart = !activity && Boolean(ghConnected) && trendPoints.length > 0;
  return (
      <div className="ov-grid-dash-2">
        <section className="card ov-card">
          <div className="ov-card-head">
            <h3>
              <Activity size={14} />{' '}
              {activity ? `GitHub Activity (@${activity.login})` : ghConnected ? `Live Scan Activity${ghLogin ? ` (@${ghLogin})` : ''}` : 'GitHub Activity'}
            </h3>
            {activity ? (
              <span className="ov-chip-muted">{formatMonthRange(activity.from, activity.to)}</span>
            ) : ghConnected ? (
              <span className="ov-chip-muted">GitHub App connected</span>
            ) : null}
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
          ) : showScanChart ? (
            <>
              <div
                style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 76, padding: '8px 2px 2px' }}
                role="img"
                aria-label="Real-time GateLoom scan activity chart"
              >
                {trendPoints.map((d) => {
                  const pct = d.findings === 0 ? 18 : Math.max(24, Math.round((d.findings / maxTrend) * 100));
                  const level = d.findings === 0 ? 1 : d.findings >= 6 ? 4 : d.findings >= 3 ? 3 : 2;
                  return (
                    <div
                      key={d.id}
                      style={{ flex: '1 1 0', maxWidth: 44, height: '100%', display: 'flex', alignItems: 'flex-end', cursor: 'pointer' }}
                      title={`${d.label}: ${d.findings} finding${d.findings === 1 ? '' : 's'} · ${d.fixed} fixed · ${d.chains} chain${d.chains === 1 ? '' : 's'}`}
                      onClick={() => onOpenScan(d.id)}
                    >
                      <span
                        style={{
                          width: '100%',
                          height: `${pct}%`,
                          borderRadius: 4,
                          background: HEAT_COLORS[level],
                          transition: 'height 0.25s ease',
                        }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="ov-card-foot">
                <span>
                  <b>{stats?.totalScans ?? trendPoints.length}</b> real scan{(stats?.totalScans ?? trendPoints.length) === 1 ? '' : 's'} tracked · live via SSE
                </span>
                <span className="ov-heat-scale">
                  Clean
                  {HEAT_COLORS.map((c) => (
                    <i key={c} style={{ background: c }} />
                  ))}
                  Active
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
            {historyCount > 5 && (
              <span className="ov-chip-muted">{historyCount - 5} more</span>
            )}
          </div>
          {recentScans.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>No saved scans yet.</p>
          ) : (
            <div className="ov-recent-list">
              {recentScans.map((item) => (
                <button
                  key={item.id}
                  className={`ov-recent-row ${item.id === runId ? 'active' : ''}`}
                  onClick={() => onOpenScan(item.id)}
                >
                  <span className="ov-recent-dot" />
                  <span className="ov-recent-name" title={item.sourceRef}>
                    {shortSource(item.sourceRef)}
                  </span>
                  <span className="ov-recent-meta">
                    {item.summary?.totalFindings ?? 0}f/{item.summary?.fixedVerified ?? 0}✓
                  </span>
                  <span className="ov-recent-time">{relativeTime(item.createdAt)}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
  );
}
