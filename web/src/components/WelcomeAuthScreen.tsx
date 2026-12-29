import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Cloud,
  GitBranch,
  Github,
  Globe,
  HardDrive,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { AuroraCanvas } from './AuroraCanvas.tsx';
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

  if (!isWelcome) {
    return (
      <div className="welcome-backdrop welcome-split-backdrop" role="dialog" aria-label="Sign in to GateLoom">
        <div className="welcome-split">
          <aside className="welcome-split-left">
            <AuroraCanvas />
            <div className="welcome-scrim" aria-hidden="true" />
            <div className="welcome-split-brand">
              <div className="welcome-logo-wrap">
                <ShieldCheck size={22} style={{ color: '#38bdf8' }} />
              </div>
              <span className="welcome-split-brand-name">GateLoom</span>
              <span className="welcome-split-pill">OSS · MIT</span>
            </div>

            <div className="welcome-split-hero">
              <h1 className="welcome-split-h1">
                Cross-file CI/CD &amp; container security verification.
              </h1>
              <p className="welcome-split-lead">
                Links <code>.github/workflows/*.yml</code>, <code>Dockerfile</code>, and{' '}
                <code>docker-compose*.yml</code> together — catches multi-file risk chains,
                re-verifies patches in memory, and seals every run in a SHA-256 audit receipt.
              </p>

              <div className="welcome-split-features">
                <div className="welcome-feat-card">
                  <div className="welcome-feat-icon">
                    <GitBranch size={16} />
                  </div>
                  <div>
                    <div className="welcome-feat-title">Cross-File Risk Chains (CF-001 – CF-003)</div>
                    <div className="welcome-feat-desc">
                      Proves when workflow secrets, broad permissions, or event injections chain directly into your built container.
                    </div>
                  </div>
                </div>
                <div className="welcome-feat-card">
                  <div className="welcome-feat-icon welcome-feat-icon-green">
                    <ShieldCheck size={16} />
                  </div>
                  <div>
                    <div className="welcome-feat-title">Deterministically Verified Patches</div>
                    <div className="welcome-feat-desc">
                      Every auto-patch is re-parsed and re-scanned for zero regressions. External SHAs &amp; digests are flagged manual review — never guessed.
                    </div>
                  </div>
                </div>
                <div className="welcome-feat-card">
                  <div className="welcome-feat-icon">
                    <Lock size={16} />
                  </div>
                  <div>
                    <div className="welcome-feat-title">Privacy-First Cloud Storage</div>
                    <div className="welcome-feat-desc">
                      Tenant-isolated SQLite receipts only. Your repos are never cloned and your LLM API keys stay strictly on your device.
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="welcome-split-meta">
              <span>Static analysis only</span>
              <span>·</span>
              <span>Never executes untrusted code</span>
              <span>·</span>
              <span>Zero passwords stored</span>
            </div>
          </aside>

          <main className="welcome-split-right">
            <div className="welcome-login-panel">
              <div>
                <h2 className="welcome-login-heading">Sign in to GateLoom</h2>
                <p className="welcome-login-sub">
                  Continue with your GitHub account to access your cloud workspace, synced scans, and SHA-256 audit receipts.
                </p>
              </div>

              <button
                type="button"
                className="welcome-btn welcome-btn-github"
                onClick={handleGitHubSignIn}
              >
                <Github size={17} />
                <span>Continue with GitHub</span>
              </button>

              {!oauthConfigured && (
                <div className="welcome-notice" role="status">
                  <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>
                    GitHub OAuth is not configured on this server yet. Add your OAuth credentials on the VPS to enable sign-in.
                  </span>
                </div>
              )}

              <div className="welcome-divider" />

              <ul className="welcome-list">
                <li>
                  <Check size={14} style={{ color: '#38bdf8', flexShrink: 0 }} />
                  <span>No passwords — verified via GitHub OAuth</span>
                </li>
                <li>
                  <Check size={14} style={{ color: '#38bdf8', flexShrink: 0 }} />
                  <span>Raw OAuth tokens discarded immediately</span>
                </li>
                <li>
                  <Check size={14} style={{ color: '#38bdf8', flexShrink: 0 }} />
                  <span>Delete any scan or your account anytime</span>
                </li>
              </ul>

              {onClose && (
                <button
                  type="button"
                  className="welcome-btn welcome-btn-local"
                  style={{ height: 34, fontSize: 12 }}
                  onClick={onClose}
                >
                  Continue without signing in
                </button>
              )}
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="welcome-backdrop" role="dialog" aria-label="Welcome to GateLoom">
      <div className="welcome-shell">
        <div className="welcome-brand">
          <div className="welcome-logo-wrap">
            <ShieldCheck size={24} style={{ color: '#38bdf8' }} />
          </div>
          <h1 className="welcome-title">Welcome to GateLoom</h1>
          <p className="welcome-sub">
            Cross-file CI/CD &amp; container security verification. Choose how you want to run this desktop workspace.
          </p>
        </div>

        <div className="welcome-grid">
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
          <span>You can switch between Local Mode and Cloud Sync anytime in Settings.</span>
        </div>
      </div>
    </div>
  );
}
