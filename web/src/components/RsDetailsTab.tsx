import { useState } from 'react';
import { Check, CheckCircle2, Copy, ExternalLink, ShieldCheck } from 'lucide-react';
import type { ScanRun } from '../api.ts';

interface RsDetailsTabProps {
  run: ScanRun | null;
  githubUrl: string | null;
  activePath: string | null;
}

export function RsDetailsTab({ run, githubUrl, activePath }: RsDetailsTabProps) {
  const [copied, setCopied] = useState(false);

  if (!run) {
    return (
      <div className="rs-empty">
        <div className="rs-medallion"><ShieldCheck size={22} /></div>
        <p>No scan loaded yet.</p>
      </div>
    );
  }

  async function copySummary() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(run!.summary, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  }

  return (
    <div className="rs-details">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div>
          <span className="kicker">Source</span>
          <div style={{ wordBreak: 'break-all', fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text)' }}>
            {run.sourceRef}
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div>
            <span className="kicker">Scan ID</span>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text)' }}>{run.id}</div>
          </div>
          <div>
            <span className="kicker">Mode</span>
            <div style={{ fontSize: 11, color: 'var(--text)' }}>{run.llmMode}</div>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, margin: '12px 0' }}>
        <div style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border)' }}>
          <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--text)' }}>{run.summary.totalFiles}</div>
          <div className="muted" style={{ fontSize: 10 }}>Files scanned</div>
        </div>
        <div style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border)' }}>
          <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--text)' }}>{run.summary.totalFindings}</div>
          <div className="muted" style={{ fontSize: 10 }}>Findings</div>
        </div>
        <div style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border)' }}>
          <div style={{ fontSize: 17, fontWeight: 700, color: '#4ade80' }}>{run.summary.fixedVerified}</div>
          <div className="muted" style={{ fontSize: 10 }}>Verified fixes</div>
        </div>
        <div style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border)' }}>
          <div style={{ fontSize: 17, fontWeight: 700, color: '#fbbf24' }}>{run.summary.manualReview}</div>
          <div className="muted" style={{ fontSize: 10 }}>Manual review</div>
        </div>
      </div>

      {githubUrl && (
        <a
          className="btn"
          href={githubUrl}
          target="_blank"
          rel="noreferrer"
          style={{ width: '100%', justifyContent: 'center', marginBottom: 12 }}
        >
          <ExternalLink size={12} /> Open {activePath?.split('/').pop() ?? 'file'} on GitHub
        </a>
      )}

      <div className="kicker" style={{ marginBottom: 6 }}>Checks Performed</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 12 }}>
        {run.summary.checksPerformed.map((chk) => (
          <div
            key={chk}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 6,
              padding: '6px 8px',
              borderRadius: 7,
              background: 'var(--bg)',
              border: '1px solid var(--border)',
              fontSize: 11,
              lineHeight: 1.4,
              color: 'var(--text)',
            }}
          >
            <CheckCircle2 size={12} style={{ color: '#4ade80', flexShrink: 0, marginTop: 2 }} />
            <span>{chk}</span>
          </div>
        ))}
      </div>

      <details>
        <summary
          style={{
            cursor: 'pointer',
            fontSize: 11,
            color: 'var(--accent)',
            fontFamily: 'var(--font-mono)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span>Raw Summary JSON</span>
        </summary>
        <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => void copySummary()}
            style={{ alignSelf: 'flex-end', fontSize: 10.5 }}
          >
            {copied ? <><Check size={11} /> Copied</> : <><Copy size={11} /> Copy JSON</>}
          </button>
          <pre
            className="rs-json"
            style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word', overflowX: 'hidden' }}
          >
            {JSON.stringify(run.summary, null, 2)}
          </pre>
        </div>
      </details>
    </div>
  );
}
