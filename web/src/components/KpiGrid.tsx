import type { ScanRun } from '../api.ts';

export function KpiGrid({ run }: { run: ScanRun }) {
  return (
    <section className="kpi-grid">
      <div className="kpi"><div className="kpi-num">{run.summary.totalFiles}</div><div className="kpi-lbl">Files Scanned</div></div>
      <div className="kpi"><div className={`kpi-num ${run.summary.crossFileChains > 0 ? 'red' : ''}`}>{run.summary.crossFileChains}</div><div className="kpi-lbl">Cross-File Chains ({run.summary.mitigatedChains} mitigated)</div></div>
      <div className="kpi"><div className="kpi-num green">{run.summary.fixedVerified}</div><div className="kpi-lbl">Fixed &amp; Re-Verified</div></div>
      <div className="kpi"><div className="kpi-num amber">{run.summary.manualReview}</div><div className="kpi-lbl">Manual Review (No Fake SHAs/Digests)</div></div>
      <div className="kpi"><div className="kpi-num slate">{run.summary.suppressedByContext}</div><div className="kpi-lbl">Context Rule Exceptions</div></div>
      <div className="kpi">
        <div className={`kpi-num ${run.auditChainValid ? 'green' : 'red'}`}>
          {run.auditChainValid ? 'VALID' : 'BROKEN'}
        </div>
        <div className="kpi-lbl">SHA-256 Audit Chain</div>
      </div>
    </section>
  );
}
