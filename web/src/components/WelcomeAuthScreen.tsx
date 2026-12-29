import { useState } from 'react';
import { AlertCircle, ArrowRight, Check, Cloud, Github, Globe, HardDrive, ShieldCheck } from 'lucide-react';
import './welcomeAuth.css';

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
    () => localStorage.getItem('gateloom-cloud-url') || '',
  );
  const isWelcome = mode === 'electron-welcome';

  const handleGitHubSignIn = () => {
    const target = serverUrl.trim().replace(/\/$/, '') || window.location.origin;
    localStorage.setItem('gateloom-cloud-url', target);
    onSignIn(target);
  };

  return (
    <div
      className="welcome-backdrop"
      role="dialog"
      aria-label={isWelcome ? 'Welcome to GateLoom' : 'Sign in to GateLoom'}
    >
      <div className={`welcome-shell ${isWelcome ? '' : 'welcome-shell-narrow'}`}>
        <div className="welcome-brand">
          <div className="welcome-logo-wrap">
            <ShieldCheck size={26} style={{ color: '#38bdf8' }} />
          </div>
          <h1 className="welcome-title">
            {isWelcome ? 'Welcome to GateLoom' : 'Sign in to GateLoom'}
          </h1>
          <p className="welcome-sub">
            {isWelcome
              ? 'Cross-file CI/CD & container security verification. Choose how you want to run this desktop workspace.'
              : 'Authenticate with GitHub to access your cloud workspace, synced scans, and audit receipts.'}
          </p>
        </div>

        <div className={`welcome-grid ${isWelcome ? '' : 'welcome-grid-single'}`}>
          {isWelcome && (
            <section className="welcome-card">
              <div className="welcome-card-head">
                <div className="welcome-card-icon welcome-card-icon-local">
                  <HardDrive size={18} />
                </div>
                <span className="welcome-badge welcome-badge-local">Private</span>
              </div>
              <h2 className="welcome-card-title">Local Mode</h2>
              <p className="welcome-card-desc">
                Run everything directly on this computer with zero external network required.
              </p>
              <ul className="welcome-list">
                <li>
                  <Check size={14} style={{ color: '#34d399', flexShrink: 0 }} />
                  <span>No login or account needed</span>
                </li>
                <li>
                  <Check size={14} style={{ color: '#34d399', flexShrink: 0 }} />
                  <span>History stored locally in SQLite</span>
                </li>
                <li>
                  <Check size={14} style={{ color: '#34d399', flexShrink: 0 }} />
                  <span>Works 100% offline</span>
                </li>
              </ul>
              <button
                type="button"
                className="welcome-btn welcome-btn-local"
                onClick={onContinueOffline}
              >
                <span>Continue Offline</span>
                <ArrowRight size={14} />
              </button>
            </section>
          )}

          <section className="welcome-card welcome-card-cloud">
            <div className="welcome-card-head">
              <div className="welcome-card-icon welcome-card-icon-cloud">
                <Cloud size={18} />
              </div>
              <span className="welcome-badge welcome-badge-cloud">Cloud Sync</span>
            </div>
            <h2 className="welcome-card-title">Sign in with GitHub</h2>
            <p className="welcome-card-desc">
              Sync account metadata and scan receipts across desktop and web.
            </p>
            <ul className="welcome-list">
              <li>
                <Check size={14} style={{ color: '#38bdf8', flexShrink: 0 }} />
                <span>Resume scans from any device</span>
              </li>
              <li>
                <Check size={14} style={{ color: '#38bdf8', flexShrink: 0 }} />
                <span>Tenant-isolated cloud storage</span>
              </li>
              <li>
                <Check size={14} style={{ color: '#38bdf8', flexShrink: 0 }} />
                <span>API keys stay on your device</span>
              </li>
            </ul>

            {isWelcome && (
              <label className="welcome-field">
                <span className="welcome-field-label">Server URL (optional)</span>
                <div className="welcome-input-wrap">
                  <Globe size={13} style={{ color: 'var(--faint, #64748b)', flexShrink: 0 }} />
                  <input
                    type="url"
                    value={serverUrl}
                    onChange={(e) => setServerUrl(e.target.value)}
                    placeholder="https://app.yourdomain.com"
                    aria-label="GateLoom server URL"
                  />
                </div>
              </label>
            )}

            <button
              type="button"
              className="welcome-btn welcome-btn-github"
              onClick={handleGitHubSignIn}
            >
              <Github size={16} />
              <span>Continue with GitHub</span>
            </button>
          </section>
        </div>

        {!oauthConfigured && (
          <div className="welcome-notice" role="status">
            <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>
              GitHub OAuth is not configured on this server yet. Add your OAuth client credentials on the VPS to enable Cloud Sync.
            </span>
          </div>
        )}

        <div className="welcome-footer">
          {isWelcome ? (
            <span>You can switch between Local Mode and Cloud Sync anytime in Settings.</span>
          ) : onClose ? (
            <button
              type="button"
              className="welcome-btn welcome-btn-local"
              style={{ width: 'auto', height: 32, padding: '0 14px', fontSize: 12 }}
              onClick={onClose}
            >
              Continue without signing in
            </button>
          ) : (
            <span>Secured with GitHub OAuth · Zero passwords stored</span>
          )}
        </div>
      </div>
    </div>
  );
}
