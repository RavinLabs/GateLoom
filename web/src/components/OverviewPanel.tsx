import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileCode2,
  GitBranch,
  Link2,
  ShieldCheck,
} from 'lucide-react';
import type { ScanRun } from '../api.ts';
import { AgentSwarmPanel } from './AgentSwarmPanel.tsx';
import { ChainList } from './ChainList.tsx';
import type { AppView } from './Sidebar.tsx';
import './overviewPanel.css';

interface OverviewPanelProps {
  run: ScanRun;
  onNavigate: (view: AppView) => void;
  onPreviewFile: (path: string) => void;
}

export function OverviewPanel({ run, onNavigate, onPreviewFile }: OverviewPanelProps) {
  const s = run.summary;
  const activeChains = Math.max(0, s.crossFileChains - s.mitigatedChains);

  const sevCounts = {
    critical: run.findings.filter((f) => f.severity === 'critical' && f.status !== 'suppressed_context').length,
    high: run.findings.filter((f) => f.severity === 'high' && f.status !== 'suppressed_context').length,
    medium: run.findings.filter((f) => f.severity === 'medium' && f.status !== 'suppressed_context').length,
    low: run.findings.filter((f) => f.severity === 'low' && f.status !== 'suppressed_context').length,
  };
  const activeSevTotal = Math.max(1, sevCounts.critical + sevCounts.high + sevCounts.medium + sevCounts.low);

  const statusTotal = Math.max(1, s.totalFindings);
  const fixedPct = (s.fixedVerified / statusTotal) * 100;
  const manualPct = (s.manualReview / statusTotal) * 100;
  const ctxPct = (s.suppressedByContext / statusTotal) * 100;
  const openPct = (s.openFindings / statusTotal) * 100;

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

      {/* Distribution cards */}
      <div className="ov-grid-2">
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

        <section className="card ov-card">
          <h3>Remediation Status ({s.totalFindings} total)</h3>
          <div className="ov-bar">
            {s.fixedVerified > 0 && <span style={{ width: `${fixedPct}%`, background: '#4ade80' }} />}
            {s.manualReview > 0 && <span style={{ width: `${manualPct}%`, background: '#fbbf24' }} />}
            {s.suppressedByContext > 0 && <span style={{ width: `${ctxPct}%`, background: '#64748b' }} />}
            {s.openFindings > 0 && <span style={{ width: `${openPct}%`, background: '#f87171' }} />}
          </div>
          <div className="ov-legend">
            <span><i style={{ background: '#4ade80' }} /> Verified Fix <b>{s.fixedVerified}</b></span>
            <span><i style={{ background: '#fbbf24' }} /> Manual Review <b>{s.manualReview}</b></span>
            <span><i style={{ background: '#64748b' }} /> Context Rule <b>{s.suppressedByContext}</b></span>
            <span><i style={{ background: '#f87171' }} /> Open <b>{s.openFindings}</b></span>
          </div>
        </section>
      </div>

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
