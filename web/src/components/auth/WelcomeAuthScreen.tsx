import { useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Cloud,
  GitBranch,
  Github,
  HardDrive,
  Lock,
  ShieldCheck,
  Smartphone,
  User,
} from 'lucide-react';
import { AuroraCanvas } from './AuroraCanvas.tsx';
import './welcomeAuth.css';

export interface AuthenticatedUser {
  id: string;
  login: string;
  role: string;
}

interface WelcomeAuthScreenProps {
  mode: 'electron-welcome' | 'web-login';
  oauthConfigured: boolean;
  emailOtpConfigured?: boolean;
  onContinueOffline?: () => void;
  onSignIn: (serverUrl: string) => void;
  onAuthSuccess?: (user: AuthenticatedUser, token?: string) => void;
  onClose?: () => void;
}

export function WelcomeAuthScreen({
  mode,
  oauthConfigured,
  onContinueOffline,
  onSignIn,
  onAuthSuccess,
  onClose,
}: WelcomeAuthScreenProps) {
  const isWelcome = mode === 'electron-welcome';
  const [step, setStep] = useState<'signin' | 'admin'>('signin');
  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const totpInputRef = useRef<HTMLInputElement>(null);

  const apiBase = isWelcome ? 'https://gateloom.averqel.com' : '';

  const handleGitHubSignIn = () => {
    const trimmedNick = nickname.trim();
    if (trimmedNick) {
      try {
        localStorage.setItem('gateloom-pending-nickname', trimmedNick);
      } catch {
        // ignore storage errors
      }
    }
    const target = isWelcome ? 'https://gateloom.averqel.com' : window.location.origin;
    localStorage.setItem('gateloom-cloud-url', target);
    onSignIn(target);
  };

  async function handleNicknameCheck(e?: FormEvent) {
    e?.preventDefault();
    const trimmed = nickname.trim();
    if (!trimmed) {
      handleGitHubSignIn();
      return;
    }
    setBusy(true);
    setAuthError(null);
    setInfoMsg(null);
    try {
      const res = await fetch(`${apiBase}/api/auth/email/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; step?: 'admin'; error?: string };
      if (res.ok && data.step === 'admin') {
        setStep('admin');
        setPassword('');
        setTotpCode('');
        setInfoMsg('Enter your password and 6-digit authenticator code.');
        return;
      }
      // Normal user nickname — proceed straight to GitHub OAuth sign-in.
      handleGitHubSignIn();
    } catch {
      handleGitHubSignIn();
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminVerify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setAuthError(null);
    try {
      const res = await fetch(`${apiBase}/api/auth/admin/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: nickname.trim(),
          password,
          totpCode: totpCode.trim(),
          client: isWelcome ? 'electron' : 'web',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        token?: string;
        user?: AuthenticatedUser;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setAuthError(data.error ?? 'Invalid credentials or authenticator code.');
        return;
      }
      onAuthSuccess?.(data.user, data.token);
    } catch {
      setAuthError('Could not verify credentials. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function resetStep() {
    setStep('signin');
    setPassword('');
    setTotpCode('');
    setAuthError(null);
    setInfoMsg(null);
  }

  if (!isWelcome) {
    return (
      <div className="welcome-backdrop welcome-split-backdrop" role="dialog" aria-label="Sign in to GateLoom">
        <div className="welcome-split">
          <aside className="welcome-split-left">
            <AuroraCanvas />
            <div className="welcome-scrim" aria-hidden="true" />
            <div className="welcome-split-brand">
              <div className="welcome-logo-wrap">
                <img src="/logo.svg" alt="GateLoom logo" style={{ width: 28, height: 28, display: 'block', borderRadius: 6 }} />
              </div>
              <span className="welcome-split-brand-name">GateLoom</span>
              <span className="welcome-split-pill">OSS · Apache-2.0</span>
            </div>

            <div className="welcome-split-hero">
              <h1 className="welcome-split-h1">
                Universal cross-file cloud &amp; DevSecOps verification.
              </h1>
              <p className="welcome-split-lead">
                Correlates CI/CD, Docker, Kubernetes, Terraform/IaC, Serverless, Packages,
                Secrets/TLS, and Governance together — catches multi-file risk chains,
                re-verifies patches in memory, and seals every run in a SHA-256 audit receipt.
              </p>

              <div className="welcome-split-features">
                <div className="welcome-feat-card">
                  <div className="welcome-feat-icon">
                    <GitBranch size={16} />
                  </div>
                  <div>
                    <div className="welcome-feat-title">Cross-File Risk Chains (CF-001 – CF-008)</div>
                    <div className="welcome-feat-desc">
                      Proves when workflow secrets, broad IAM, unpinned images, or exposed configs chain across your cloud stack.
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
                <h2 className="welcome-login-heading">
                  {step === 'admin' ? 'Admin verification' : 'Sign in to GateLoom'}
                </h2>
                <p className="welcome-login-sub">
                  {step === 'admin'
                    ? 'Verify access using your password and authenticator app.'
                    : 'Sign in with your GitHub account to access your cloud workspace, repositories, and SHA-256 audit receipts.'}
                </p>
              </div>

              {step === 'signin' && (
                <form className="welcome-auth-form" onSubmit={handleNicknameCheck}>
                  <label className="welcome-field">
                    <span className="welcome-field-label">Nickname (optional)</span>
                    <span className="welcome-input-wrap">
                      <User size={14} style={{ color: '#64748b', flexShrink: 0 }} />
                      <input
                        type="text"
                        autoComplete="nickname"
                        placeholder="Display name (optional)"
                        value={nickname}
                        onChange={(e) => setNickname(e.target.value)}
                        disabled={busy}
                      />
                    </span>
                  </label>
                  <button
                    type="submit"
                    className="welcome-btn welcome-btn-github"
                    disabled={busy}
                  >
                    <Github size={17} />
                    <span>{busy ? 'Opening…' : 'Continue with GitHub'}</span>
                  </button>
                </form>
              )}

              {step === 'admin' && (
                <form className="welcome-auth-form" onSubmit={handleAdminVerify}>
                  <label className="welcome-field">
                    <span className="welcome-field-label">Password</span>
                    <span className="welcome-input-wrap">
                      <Lock size={14} style={{ color: '#38bdf8', flexShrink: 0 }} />
                      <input
                        type="password"
                        autoComplete="current-password"
                        placeholder="Enter passphrase"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && totpCode.length < 6) {
                            e.preventDefault();
                            totpInputRef.current?.focus();
                          }
                        }}
                        disabled={busy}
                        autoFocus
                        required
                      />
                    </span>
                  </label>
                  <label className="welcome-field">
                    <span className="welcome-field-label">6-digit Authenticator code</span>
                    <span className="welcome-input-wrap">
                      <Smartphone size={14} style={{ color: '#34d399', flexShrink: 0 }} />
                      <input
                        ref={totpInputRef}
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        placeholder="000000"
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        disabled={busy}
                        className="welcome-otp-input"
                        required
                      />
                    </span>
                  </label>
                  <button
                    type="submit"
                    className="welcome-btn welcome-btn-primary"
                    disabled={busy || !password || totpCode.length < 6}
                  >
                    <ShieldCheck size={15} />
                    <span>{busy ? 'Verifying…' : 'Verify Admin Access'}</span>
                  </button>
                  <div className="welcome-form-links">
                    <button type="button" className="welcome-link-btn" onClick={resetStep} disabled={busy}>
                      Back to sign in
                    </button>
                  </div>
                </form>
              )}

              {infoMsg && !authError && (
                <div className="welcome-info-msg" role="status">
                  <Check size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{infoMsg}</span>
                </div>
              )}

              {authError && (
                <div className="welcome-error-msg" role="alert">
                  <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{authError}</span>
                </div>
              )}

              {step === 'signin' && !oauthConfigured && (
                <div className="welcome-notice" role="status">
                  <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>
                    Configure GitHub OAuth credentials on the server to enable sign-in.
                  </span>
                </div>
              )}

              <div className="welcome-divider" />

              <ul className="welcome-list">
                <li>
                  <Check size={14} style={{ color: '#38bdf8', flexShrink: 0 }} />
                  <span>GitHub OAuth only — zero passwords stored</span>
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
            <img src="/logo.svg" alt="GateLoom logo" style={{ width: 30, height: 30, display: 'block', borderRadius: 6 }} />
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
