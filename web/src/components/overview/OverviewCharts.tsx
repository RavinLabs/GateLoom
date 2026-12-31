import { PieChart, TrendingUp } from 'lucide-react';
import type { OverviewStats, ScanRun } from '../../api/api.ts';
import './overviewCharts.css';
export function OverviewDonutCard({ run }: { run: ScanRun }) {
  const s = run.summary;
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
  return (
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
  );
}
export function OverviewTrendCard({ stats }: { stats: OverviewStats | null }) {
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
  return (
      <section className="card ov-card">
        <div className="ov-card-head">
          <h3><TrendingUp size={14} /> Scan Trend (last {trend.length} run{trend.length === 1 ? '' : 's'})</h3>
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
  );
}
export function OverviewSeverityCard({ run }: { run: ScanRun }) {
  const sevCounts = {
    critical: run.findings.filter((f) => f.severity === 'critical' && f.status !== 'suppressed_context').length,
    high: run.findings.filter((f) => f.severity === 'high' && f.status !== 'suppressed_context').length,
    medium: run.findings.filter((f) => f.severity === 'medium' && f.status !== 'suppressed_context').length,
    low: run.findings.filter((f) => f.severity === 'low' && f.status !== 'suppressed_context').length,
  };
  const activeSevTotal = Math.max(1, sevCounts.critical + sevCounts.high + sevCounts.medium + sevCounts.low);
  return (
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
  );
}
