import { useState } from 'react';
import { Cloud, Github, HardDrive, ShieldCheck } from 'lucide-react';

interface WelcomeAuthScreenProps {
  mode: 'electron-welcome' | 'web-login';
  oauthConfigured: boolean;
  onContinueOffline?: () => void;
  onSignIn: (serverUrl: string) => void;
  onClose?: () => void;
}

export function WelcomeAuthScreen({
  mode,
  oauthConfigured,
  onContinueOffline,
  onSignIn,
  onClose,
}: WelcomeAuthScreenProps) {
  const [serverUrl, setServerUrl] = useState<string>(
    () => localStorage.getItem('gateloom-cloud-url') || window.location.origin,
  );
  const isWelcome = mode === 'electron-welcome';

  return (
    <div
      role="dialog"
      aria-label={isWelcome ? 'Welcome to GateLoom' : 'Sign in to GateLoom'}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 90,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        background: 'rgba(6, 9, 14, 0.88)',
        backdropFilter: 'blur(16px)',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: isWelcome ? 560 : 420,
          borderRadius: 18,
          background: 'var(--panel, #0f141c)',
          border: '1px solid var(--border-strong, rgba(148,163,184,0.22))',
          boxShadow: '0 28px 64px rgba(0,0,0,0.6)',
          padding: 24,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <ShieldCheck size={24} style={{ color: 'var(--accent, #38bdf8)' }} />
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>
              {isWelcome ? 'Welcome to GateLoom' : 'Sign in to GateLoom'}
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--muted, #94a3b8)' }}>
              {isWelcome
                ? 'Choose how you want to run this desktop app. You can switch later in Settings.'
                : 'Sign in with GitHub to access your cloud workspace and synced scan history.'}
            </p>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isWelcome ? '1fr 1fr' : '1fr',
            gap: 12,
          }}
        >
          {isWelcome && (
            <button
              type="button"
              onClick={onContinueOffline}
              style={{
                textAlign: 'left',
                padding: 16,
                borderRadius: 14,
                border: '1px solid var(--border, rgba(148,163,184,0.2))',
                background: 'rgba(255,255,255,0.03)',
                color: 'var(--text, #f1f5f9)',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <HardDrive size={20} style={{ color: '#34d399' }} />
              <div style={{ fontSize: 13.5, fontWeight: 600 }}>Continue Offline</div>
              <div style={{ fontSize: 11.5, color: 'var(--muted, #94a3b8)', lineHeight: 1.45 }}>
                100% local on this device. No login, no VPS connection. Scans stay in local SQLite.
              </div>
            </button>
          )}

          <div
            style={{
              padding: 16,
              borderRadius: 14,
              border: '1px solid rgba(56,189,248,0.34)',
              background: 'rgba(56,189,248,0.07)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Cloud size={18} style={{ color: 'var(--accent, #38bdf8)' }} />
              <span style={{ fontSize: 13.5, fontWeight: 600 }}>Sign in with GitHub</span>
            </div>
            <p style={{ margin: 0, fontSize: 11.5, color: 'var(--muted, #94a3b8)', lineHeight: 1.45 }}>
              Connect to your GateLoom server. Account metadata & scan receipts sync across devices; API keys never leave your device.
            </p>
            {isWelcome && (
              <input
                type="url"
                value={serverUrl}
                onChange={(e) => setServerUrl(e.target.value)}
                placeholder="https://app.yourdomain.com"
                aria-label="GateLoom server URL"
                style={{
                  height: 32,
                  padding: '0 10px',
                  borderRadius: 9,
                  border: '1px solid var(--border, rgba(148,163,184,0.22))',
                  background: 'rgba(0,0,0,0.3)',
                  color: 'var(--text, #f1f5f9)',
                  fontSize: 11.5,
                }}
              />
            )}
            <button
              type="button"
              onClick={() => {
                const target = serverUrl.trim().replace(/\/$/, '') || window.location.origin;
                localStorage.setItem('gateloom-cloud-url', target);
                onSignIn(target);
              }}
              className="btn btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 10 }}
            >
              <Github size={15} />
              <span>Continue with GitHub</span>
            </button>
            {!oauthConfigured && (
              <span style={{ fontSize: 10.5, color: '#fbbf24' }}>
                Server OAuth env vars not set yet (`GITHUB_OAUTH_CLIENT_ID` / `GITHUB_OAUTH_CLIENT_SECRET`).
              </span>
            )}
          </div>
        </div>

        {onClose && !isWelcome && (
          <button
            type="button"
            className="btn"
            onClick={onClose}
            style={{ alignSelf: 'flex-end', borderRadius: 10 }}
          >
            Continue without signing in
          </button>
        )}
      </div>
    </div>
  );
}
