import { useEffect, useState } from 'react';
import { ExternalLink, Globe, RefreshCw, ShieldCheck } from 'lucide-react';
import './browserTab.css';

interface HeaderCheckItem {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  value: string | null;
  detail: string;
  remediation: string;
}

interface BrowserHeaderScanReport {
  url: string;
  finalUrl: string;
  statusCode: number;
  durationMs: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  score: number;
  https: boolean;
  checks: HeaderCheckItem[];
  headers: Record<string, string>;
  scannedAt: string;
}

interface BrowserStatus {
  level1: boolean;
  level2Enabled: boolean;
  mode: 'headers' | 'playwright';
}

export function RsBrowserTab() {
  const isDesktop = Boolean((window as { gateloomDesktop?: { isDesktop?: boolean } }).gateloomDesktop?.isDesktop);
  const [urlInput, setUrlInput] = useState('https://gateloom.averqel.com');
  const [activeUrl, setActiveUrl] = useState<string | null>(null);
  const [frameKey, setFrameKey] = useState(0);
  const [tabMode, setTabMode] = useState<'audit' | 'live'>('audit');
  const [status, setStatus] = useState<BrowserStatus | null>(null);
  const [report, setReport] = useState<BrowserHeaderScanReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/browser/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: BrowserStatus | null) => d && setStatus(d))
      .catch(() => {});
  }, []);

  async function runAudit(e?: React.FormEvent) {
    e?.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    setBusy(true);
    setError(null);
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    setActiveUrl(normalized);
    try {
      const res = await fetch('/api/browser/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: normalized }),
      });
      const data = (await res.json()) as BrowserHeaderScanReport & { error?: string };
      if (!res.ok) {
        setReport(null);
        setError(data.error ?? `HTTP ${res.status}`);
        return;
      }
      setReport(data);
    } catch {
      setError('Failed to scan URL security headers.');
    } finally {
      setBusy(false);
    }
  }

  const gradeCls = report ? `br-grade br-grade-${report.grade.toLowerCase()}` : 'br-grade';

  return (
    <div className="br-root">
      <form className="br-bar" onSubmit={(e) => void runAudit(e)}>
        <label className="br-url-wrap" aria-label="Target URL">
          <Globe size={13} style={{ color: 'var(--faint)', flexShrink: 0 }} />
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://your-app.com"
          />
        </label>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          <RefreshCw size={12} /> {busy ? 'Scanning…' : 'Scan'}
        </button>
      </form>

      <div className="br-mode-row">
        <div className="br-seg" role="group" aria-label="Browser view mode">
          <button
            type="button"
            className={`br-seg-btn ${tabMode === 'audit' ? 'active' : ''}`}
            onClick={() => setTabMode('audit')}
          >
            Header Audit
          </button>
          <button
            type="button"
            className={`br-seg-btn ${tabMode === 'live' ? 'active' : ''}`}
            onClick={() => {
              if (!activeUrl && urlInput.trim()) {
                const n = /^https?:\/\//i.test(urlInput.trim()) ? urlInput.trim() : `https://${urlInput.trim()}`;
                setActiveUrl(n);
              }
              setTabMode('live');
            }}
          >
            Live View
          </button>
        </div>
        <span className="br-mode-pill">
          {isDesktop
            ? 'Level 2 · Electron Chromium'
            : status?.level2Enabled
              ? 'Level 2 · Headless Enabled'
              : 'Level 1 · SSRF-Safe Headers'}
        </span>
      </div>

      {error && (
        <div className="error-box" role="alert" style={{ marginTop: 0 }}>
          {error}
        </div>
      )}

      {tabMode === 'live' ? (
        <div className="br-frame-wrap" style={{ display: 'flex', flexDirection: 'column' }}>
          {activeUrl ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, padding: '6px 9px', borderBottom: '1px solid var(--border)', background: 'var(--panel)', flexShrink: 0 }}>
                <span className="muted" style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {activeUrl}
                </span>
                <div style={{ display: 'flex', gap: 5 }}>
                  <button type="button" className="pv-icon-btn" onClick={() => setFrameKey((k) => k + 1)} title="Reload live view">
                    <RefreshCw size={11} />
                  </button>
                  <a className="pv-icon-btn" href={activeUrl} target="_blank" rel="noreferrer" title="Open externally">
                    <ExternalLink size={11} />
                  </a>
                </div>
              </div>
              <iframe
                key={`${activeUrl}:${frameKey}`}
                className="br-frame"
                src={activeUrl}
                title={`Live browser view of ${activeUrl}`}
                sandbox="allow-scripts allow-forms allow-same-origin"
                referrerPolicy="no-referrer"
              />
            </>
          ) : (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--muted)', fontSize: 12 }}>
              Enter a URL and click Scan to open it live.
            </div>
          )}
        </div>
      ) : report ? (
        <>
          <div className="br-summary">
            <div className={gradeCls}>{report.grade}</div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>Score {report.score}/100</span>
                <span className="muted" style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5 }}>
                  HTTP {report.statusCode} · {report.durationMs}ms
                </span>
              </div>
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 10.5,
                  color: 'var(--muted)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={report.finalUrl}
              >
                {report.finalUrl}
              </div>
            </div>
            <a className="btn" href={report.finalUrl} target="_blank" rel="noreferrer" title="Open URL in browser">
              <ExternalLink size={12} />
            </a>
          </div>

          <div className="br-checks">
            {report.checks.map((c) => (
              <div key={c.id} className="br-check">
                <div className="br-check-top">
                  <span>{c.label}</span>
                  <span className={`br-status br-status-${c.status}`}>{c.status}</span>
                </div>
                {c.value && <div className="br-check-val">{c.value}</div>}
                <div className="br-check-desc">{c.detail}</div>
                {c.status !== 'pass' && (
                  <div className="br-check-desc" style={{ color: '#cbd5e1' }}>
                    <b>Fix:</b> {c.remediation}
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      ) : (
        <div
          style={{
            padding: '28px 16px',
            borderRadius: 10,
            border: '1px dashed var(--border-strong)',
            background: 'var(--bg)',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
            color: 'var(--muted)',
            fontSize: 12,
          }}
        >
          <ShieldCheck size={22} style={{ color: 'var(--accent)' }} />
          <strong style={{ color: 'var(--text)' }}>Live Security Header Auditor</strong>
          <span>
            Enter any public <code>https://</code> URL to inspect TLS, HSTS, CSP, clickjacking, CORS, and cookie flags — with SSRF protection enabled.
          </span>
        </div>
      )}
    </div>
  );
}
