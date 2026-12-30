import { useEffect, useState } from 'react';
import { CheckCircle2, ChevronRight, Download, ExternalLink, Loader2, RefreshCw, ShieldAlert, XCircle } from 'lucide-react';

function fmtBytes(n: number): string {
  if (!n || n <= 0) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function SettingsUpdatesTab() {
  const updater = typeof window !== 'undefined' ? window.gateloomDesktop?.updater : undefined;
  const [state, setState] = useState<DesktopUpdaterState | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);

  useEffect(() => {
    if (!updater) return;
    void updater.getState().then(setState).catch(() => {});
    const off = updater.onState(setState);
    return () => off?.();
  }, [updater]);

  if (!updater) {
    return (
      <section className="card">
        <h2><Download size={18} /> Updates</h2>
        <p className="muted" style={{ marginTop: 8 }}>
          You are running the <strong>Web App</strong>, which updates automatically whenever a new release is deployed.
          Install the GateLoom Desktop app (<code>.exe</code>, <code>.deb</code>, <code>.rpm</code>, <code>.AppImage</code>, or <code>.dmg</code>) for one-click in-app binary updates.
        </p>
      </section>
    );
  }

  const s = state;
  const checking = s?.status === 'checking';
  const downloading = s?.status === 'downloading';
  const installing = s?.status === 'installing';
  const ready = s?.status === 'ready';
  const available = Boolean(s?.updateAvailable);

  return (
    <section className="card">
      <h2><Download size={18} /> Desktop Updates</h2>
      <p className="muted" style={{ marginTop: 6 }}>
        Downloads verify SHA-256 against <code>SHA256SUMS-desktop.txt</code>, cache in your OS temp directory (no re-downloads), and use native OS permission prompts when installing.
      </p>

      <div className="settings-grid" style={{ marginTop: 14 }}>
        <div className="card" style={{ padding: 14, background: 'rgba(15,23,42,0.55)' }}>
          <div className="small-label">Current Version</div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 18, fontWeight: 700, marginTop: 4 }}>
            v{s?.currentVersion ?? '—'}
          </div>
          <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
            Package: <code>{s?.installKind ?? 'detecting…'}</code>
          </div>
        </div>
        <div className="card" style={{ padding: 14, background: 'rgba(15,23,42,0.55)' }}>
          <div className="small-label">Latest Release</div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 18, fontWeight: 700, marginTop: 4, color: available ? '#38bdf8' : '#4ade80' }}>
            {s?.latestVersion ? `v${s.latestVersion}` : checking ? 'Checking…' : '—'}
          </div>
          <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
            {s?.assetName ? `${s.assetName} (${fmtBytes(s.assetSize)})` : available ? 'Compatible binary not found' : 'Up to date'}
          </div>
        </div>
      </div>

      {s?.status === 'up-to-date' && (
        <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 8, color: '#4ade80', fontSize: 13 }}>
          <CheckCircle2 size={15} /> GateLoom is up to date.
        </div>
      )}

      {ready && s?.cached && (
        <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 8, color: '#4ade80', fontSize: 12.5 }}>
          <CheckCircle2 size={14} /> Verified installer already cached in temp folder — ready to install without re-downloading.
        </div>
      )}

      {downloading && (
        <div style={{ marginTop: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontFamily: 'var(--font-mono)', marginBottom: 6 }}>
            <span>Downloading v{s?.latestVersion}… {s?.percent ?? 0}%</span>
            <span>{fmtBytes(s?.transferred ?? 0)} / {fmtBytes(s?.total ?? 0)} ({fmtBytes(s?.bytesPerSec ?? 0)}/s)</span>
          </div>
          <div style={{ height: 8, borderRadius: 999, background: 'rgba(148,163,184,0.16)', overflow: 'hidden' }}>
            <div
              style={{
                width: `${s?.percent ?? 0}%`,
                height: '100%',
                background: 'linear-gradient(90deg, #0284c7, #38bdf8)',
                transition: 'width 0.15s ease',
              }}
            />
          </div>
        </div>
      )}

      {s?.status === 'error' && s.error && (
        <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 8, color: '#f87171', fontSize: 12.5 }}>
          <ShieldAlert size={15} /> {s.error}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
        <button
          type="button"
          className="btn"
          disabled={checking || downloading || installing}
          onClick={() => void updater.check()}
        >
          {checking ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
          {checking ? 'Checking…' : 'Check for Updates'}
        </button>

        {available && !downloading && !installing && s?.assetUrl && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => (ready ? void updater.install() : void updater.download({ autoInstall: true }))}
          >
            <Download size={14} />
            {ready ? `Install v${s.latestVersion} Now` : `Download & Install v${s.latestVersion}`}
          </button>
        )}

        {downloading && (
          <button type="button" className="btn" onClick={() => void updater.cancel()}>
            <XCircle size={14} /> Cancel
          </button>
        )}

        {installing && (
          <button type="button" className="btn btn-primary" disabled>
            <Loader2 size={14} className="spin" /> Installing…
          </button>
        )}

        {s?.releaseUrl && (
          <button
            type="button"
            className="btn"
            onClick={() => void window.gateloomDesktop?.openExternal(s.releaseUrl)}
          >
            <ExternalLink size={14} /> Open Release
          </button>
        )}
      </div>

      {s?.releaseNotes && (
        <div style={{ marginTop: 16, borderTop: '1px solid rgba(148,163,184,0.16)', paddingTop: 12 }}>
          <button
            type="button"
            className="btn"
            style={{ width: '100%', justifyContent: 'space-between' }}
            aria-expanded={notesOpen}
            onClick={() => setNotesOpen((v) => !v)}
          >
            <span>Release Notes · {s.tagName ?? `v${s.latestVersion}`}</span>
            <ChevronRight size={14} style={{ transform: notesOpen ? 'rotate(90deg)' : 'none', transition: 'transform 0.18s ease' }} />
          </button>
          {notesOpen && (
            <pre
              style={{
                marginTop: 10,
                padding: 12,
                borderRadius: 8,
                background: 'rgba(2,6,23,0.7)',
                border: '1px solid rgba(148,163,184,0.16)',
                fontFamily: 'var(--font-mono)',
                fontSize: 11.5,
                lineHeight: 1.5,
                whiteSpace: 'pre-wrap',
                maxHeight: 280,
                overflow: 'auto',
              }}
            >
              {s.releaseNotes}
            </pre>
          )}
        </div>
      )}
    </section>
  );
}
