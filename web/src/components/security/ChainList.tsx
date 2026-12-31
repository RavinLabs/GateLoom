import { Download, Link2 } from 'lucide-react';
import type { ScanRun } from '../../api/api.ts';
import { statusClass } from './statusClass.ts';
export function ChainList({ run }: { run: ScanRun }) {
  return (
    <section className="card">
      <div className="section-head">
        <h2><Link2 size={18} /> Cross-File Risk Chains (Why Separate Warnings Miss This)</h2>
        <div className="downloads">
          <a className="btn btn-ghost" href={`/api/scans/${run.id}/diff`} download>
            <Download size={14} /> git diff
          </a>
          <a className="btn btn-ghost" href={`/api/scans/${run.id}/audit`} download>
            <Download size={14} /> audit.json
          </a>
        </div>
      </div>
      {run.chains.length === 0 ? (
        <p className="muted">No cross-file chains matched between the scanned files.</p>
      ) : (
        run.chains.map((chain) => (
          <div key={chain.id} className="chain-card">
            <div className="chain-head">
              <span className={`badge ${statusClass(chain.status)}`}>{chain.status}</span>
              <span className="rule-tag">{chain.chainId}</span>
              <strong>{chain.title}</strong>
            </div>
            <p className="why">{chain.whyCrossFileMatters}</p>
            <div className="links-list">
              {chain.links.map((lnk, i) => (
                <div key={i} className="link-item">
                  <span className="role-pill">{lnk.role}</span>
                  <code>{lnk.filePath}:{lnk.line}</code>
                  <span className="muted">{lnk.label}</span>
                  <code className="snippet">{lnk.snippet}</code>
                </div>
              ))}
            </div>
          </div>
        ))
      )}
    </section>
  );
}
