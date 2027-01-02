import { useEffect, useState } from 'react';
import { CheckCircle2, Copy, Download, Loader2, Minus, Square, X } from 'lucide-react';

/**
 * Custom frameless native title bar for the Electron desktop shell.
 * Renders nothing in regular browser tabs.
 */
export function TitleBar() {
  const bridge = typeof window !== 'undefined' ? window.gateloomDesktop : undefined;
  const [maximized, setMaximized] = useState(false);
  const [upd, setUpd] = useState<DesktopUpdaterState | null>(null);

  useEffect(() => {
    if (!bridge?.isDesktop) return;
    document.documentElement.style.setProperty('--titlebar-h', '34px');
    document.documentElement.dataset.desktop = '1';
    document.documentElement.dataset.maximized = '0';
    void bridge.isWindowMaximized?.().then(setMaximized).catch(() => {});
    const off = bridge.onWindowMaximized?.(setMaximized);
    void bridge.updater?.getState().then(setUpd).catch(() => {});
    const offUpd = bridge.updater?.onState(setUpd);
    return () => {
      document.documentElement.style.removeProperty('--titlebar-h');
      delete document.documentElement.dataset.desktop;
      delete document.documentElement.dataset.maximized;
      off?.();
      offUpd?.();
    };
  }, [bridge]);

  useEffect(() => {
    if (!bridge?.isDesktop) return;
    document.documentElement.dataset.maximized = maximized ? '1' : '0';
  }, [bridge, maximized]);

  if (!bridge?.isDesktop) return null;

  const btnStyle: React.CSSProperties = {
    width: 38,
    height: 34,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: 'none',
    background: 'transparent',
    color: '#94a3b8',
    cursor: 'pointer',
    transition: 'background 0.14s ease, color 0.14s ease',
  };

  return (
    <header
      className="gl-titlebar"
      aria-label="GateLoom window bar"
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 1000,
        height: 34,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        background: '#090c12',
        borderBottom: '1px solid rgba(148, 163, 184, 0.12)',
        paddingLeft: 12,
        userSelect: 'none',
        WebkitAppRegion: 'drag',
      } as React.CSSProperties}
      onDoubleClick={() => void bridge.toggleMaximizeWindow?.().then(setMaximized)}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <img src="/logo.svg" alt="GateLoom" width={16} height={16} style={{ borderRadius: 4 }} />
        <span style={{ fontSize: 12, fontWeight: 600, color: '#e5e7eb', letterSpacing: '-0.01em' }}>
          GateLoom
        </span>
      </div>

      <span style={{ fontSize: 11, color: '#64748b', pointerEvents: 'none' }}>
        Cross-File CI/CD &amp; Container Risk Verification
      </span>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          WebkitAppRegion: 'no-drag',
        } as React.CSSProperties}
      >
        {upd && (upd.updateAvailable || upd.status === 'downloading' || upd.status === 'ready' || upd.status === 'installing') && (
          <button
            type="button"
            aria-label={
              upd.status === 'downloading'
                ? `Downloading update ${upd.percent}%`
                : upd.status === 'ready'
                  ? `Install cached update ${upd.latestVersion ?? ''}`
                  : upd.status === 'installing'
                    ? 'Installing update'
                    : `Update available: v${upd.latestVersion ?? ''}`
            }
            title={
              upd.status === 'downloading'
                ? `Downloading v${upd.latestVersion ?? ''} (${upd.percent}%) — Click to cancel`
                : upd.status === 'ready'
                  ? `v${upd.latestVersion ?? ''} ready in temp cache — Click to install`
                  : upd.status === 'installing'
                    ? `Installing v${upd.latestVersion ?? ''}…`
                    : `Update available: v${upd.latestVersion ?? ''} — Click to download & install`
            }
            style={{
              ...btnStyle,
              width: upd.status === 'downloading' ? 58 : 38,
              gap: 4,
              color: upd.status === 'ready' ? '#4ade80' : '#38bdf8',
              fontSize: 10.5,
              fontFamily: 'var(--font-mono)',
            }}
            onClick={() => {
              if (!bridge.updater) return;
              if (upd.status === 'downloading') void bridge.updater.cancel();
              else if (upd.status === 'ready') void bridge.updater.install();
              else if (upd.status !== 'installing') void bridge.updater.download({ autoInstall: true });
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(56,189,248,0.14)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
            }}
          >
            {upd.status === 'downloading' ? (
              <>
                <Loader2 size={12} className="spin" />
                <span>{upd.percent}%</span>
              </>
            ) : upd.status === 'installing' ? (
              <Loader2 size={13} className="spin" />
            ) : upd.status === 'ready' ? (
              <CheckCircle2 size={14} />
            ) : (
              <Download size={14} />
            )}
          </button>
        )}
        <button
          type="button"
          aria-label="Minimize"
          style={btnStyle}
          onClick={() => void bridge.minimizeWindow?.()}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'rgba(255,255,255,0.08)';
            e.currentTarget.style.color = '#f8fafc';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'transparent';
            e.currentTarget.style.color = '#94a3b8';
          }}
        >
          <Minus size={14} />
        </button>
        <button
          type="button"
          aria-label={maximized ? 'Restore' : 'Maximize'}
          style={btnStyle}
          onClick={() => void bridge.toggleMaximizeWindow?.().then(setMaximized)}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'rgba(255,255,255,0.08)';
            e.currentTarget.style.color = '#f8fafc';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'transparent';
            e.currentTarget.style.color = '#94a3b8';
          }}
        >
          {maximized ? <Copy size={11} /> : <Square size={11} />}
        </button>
        <button
          type="button"
          aria-label="Close"
          style={btnStyle}
          onClick={() => void bridge.closeWindow?.()}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = '#e81123';
            e.currentTarget.style.color = '#ffffff';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'transparent';
            e.currentTarget.style.color = '#94a3b8';
          }}
        >
          <X size={14} />
        </button>
      </div>
    </header>
  );
}
