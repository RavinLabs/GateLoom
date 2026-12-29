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
            <div className="welcome-fantasy-bg" aria-hidden="true">
              <div className="welcome-aurora welcome-aurora-1" />
              <div className="welcome-aurora welcome-aurora-2" />
              <div className="welcome-aurora welcome-aurora-3" />
              <svg className="welcome-stars" viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice">
                <circle className="welcome-star" cx="62" cy="48" r="1.4" fill="#e0f2fe" style={{ animationDelay: '0s' }} />
                <circle className="welcome-star" cx="148" cy="96" r="1.1" fill="#bae6fd" style={{ animationDelay: '1.2s' }} />
                <circle className="welcome-star" cx="230" cy="40" r="1.6" fill="#f8fafc" style={{ animationDelay: '2.1s' }} />
                <circle className="welcome-star" cx="310" cy="118" r="1.0" fill="#a7f3d0" style={{ animationDelay: '0.7s' }} />
                <circle className="welcome-star" cx="420" cy="64" r="1.5" fill="#e0f2fe" style={{ animationDelay: '1.8s' }} />
                <circle className="welcome-star" cx="510" cy="36" r="1.2" fill="#ddd6fe" style={{ animationDelay: '2.6s' }} />
                <circle className="welcome-star" cx="605" cy="88" r="1.7" fill="#f8fafc" style={{ animationDelay: '0.4s' }} />
                <circle className="welcome-star" cx="695" cy="52" r="1.1" fill="#bae6fd" style={{ animationDelay: '1.5s' }} />
                <circle className="welcome-star" cx="755" cy="128" r="1.4" fill="#e0f2fe" style={{ animationDelay: '2.9s' }} />
                <circle className="welcome-star" cx="95" cy="175" r="1.0" fill="#ddd6fe" style={{ animationDelay: '2.3s' }} />
                <circle className="welcome-star" cx="372" cy="182" r="1.2" fill="#a5f3fc" style={{ animationDelay: '1.0s' }} />
                <circle className="welcome-star" cx="640" cy="166" r="1.3" fill="#e0f2fe" style={{ animationDelay: '3.2s' }} />
                <circle cx="672" cy="86" r="24" fill="rgba(224,242,254,0.12)" />
                <circle cx="672" cy="86" r="13" fill="rgba(224,242,254,0.72)" />
              </svg>
              <span className="welcome-firefly" style={{ left: '16%', bottom: '28%', animationDelay: '0s' }} />
              <span className="welcome-firefly" style={{ left: '48%', bottom: '22%', animationDelay: '2.4s' }} />
              <span className="welcome-firefly" style={{ left: '72%', bottom: '32%', animationDelay: '1.1s' }} />
              <span className="welcome-firefly" style={{ left: '84%', bottom: '20%', animationDelay: '3.6s' }} />
              <svg className="welcome-mountains" viewBox="0 0 1200 320" preserveAspectRatio="none">
                <path d="M0,220 L140,145 L280,195 L440,108 L610,185 L770,96 L940,175 L1080,128 L1200,190 L1200,320 L0,320 Z" fill="rgba(12, 29, 48, 0.72)" />
                <path d="M0,255 L190,178 L360,232 L540,152 L720,226 L900,162 L1060,218 L1200,182 L1200,320 L0,320 Z" fill="rgba(7, 17, 30, 0.88)" />
                <path d="M0,285 L240,238 L470,276 L720,228 L980,270 L1200,242 L1200,320 L0,320 Z" fill="rgba(5, 10, 18, 0.96)" />
              </svg>
            </div>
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
