import { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Github, ShieldCheck } from 'lucide-react';

interface AuthMeUser {
  id: string;
  login: string;
  avatarUrl?: string;
  role: string;
  plan?: string;
}

function authHeaders(): Record<string, string> {
  try {
    const token = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('gateloom-session-token') : null;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '••••••••';
  const head = local.slice(0, 2);
  return `${head}••••••@${domain}`;
}

/**
 * Unified Profile & Account details rendered below Profile preferences.
 * Every user sees the same GitHub Account card; only `super_admin` sees the extra
 * isolated Admin Account card below it.
 */
export function ProfileAccountCard() {
  const [user, setUser] = useState<AuthMeUser | null>(null);
  const [revealAdmin, setRevealAdmin] = useState(false);

  useEffect(() => {
    fetch('/api/auth/me', { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { authenticated?: boolean; user?: AuthMeUser | null } | null) => {
        if (d?.authenticated && d.user) setUser(d.user);
      })
      .catch(() => {});
  }, []);

  const isAdmin = user?.role === 'super_admin';
  const isEmailOnlyAdmin = Boolean(isAdmin && user?.login.includes('@'));

  return (
    <>
      <section className="card" style={{ marginTop: 14 }}>
        <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Github size={18} /> GitHub Account
        </h2>
        {user && !isEmailOnlyAdmin ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.login}
                  width={36}
                  height={36}
                  style={{ borderRadius: 10, border: '1px solid rgba(148,163,184,0.2)' }}
                />
              ) : (
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    background: 'rgba(56,189,248,0.12)',
                    border: '1px solid rgba(56,189,248,0.25)',
                    display: 'grid',
                    placeItems: 'center',
                    color: '#38bdf8',
                  }}
                >
                  <Github size={18} />
                </div>
              )}
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text, #f8fafc)' }}>@{user.login}</div>
                <div className="muted" style={{ fontSize: 11.5 }}>
                  Plan: <strong style={{ textTransform: 'uppercase' }}>{user.plan ?? 'free'}</strong> · GitHub OAuth verified
                </div>
              </div>
            </div>
            <span className="ghs-pill ghs-pill-ok">
              <CheckCircle2 size={12} /> Connected
            </span>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div className="muted" style={{ fontSize: 12.5, lineHeight: 1.5 }}>
              {isEmailOnlyAdmin
                ? 'Your GitHub account is separate from your Super Admin session. Sign in with GitHub anytime to link repositories.'
                : 'Sign in with GitHub to sync your profile, repositories, and scan history across devices.'}
            </div>
            <a href="/api/auth/github/start?client=web" className="btn btn-primary" style={{ textDecoration: 'none' }}>
              <Github size={14} /> {isEmailOnlyAdmin ? 'Connect GitHub' : 'Sign in with GitHub'}
            </a>
          </div>
        )}
      </section>

      {isAdmin && (
        <section
          className="card"
          style={{
            marginTop: 14,
            borderColor: 'rgba(56,189,248,0.32)',
            background: 'linear-gradient(180deg, rgba(56,189,248,0.06) 0%, transparent 70%)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldCheck size={18} style={{ color: '#38bdf8' }} /> Admin Account
            </h2>
            <span className="ghs-pill ghs-pill-ok" style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5 }}>
              SUPER_ADMIN
            </span>
          </div>
          <p className="muted" style={{ margin: '8px 0 12px', fontSize: 12, lineHeight: 1.5 }}>
            Isolated from normal user GitHub accounts. Protected by <code>scrypt</code> passphrase + Google Authenticator (TOTP).
          </p>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              padding: '10px 12px',
              borderRadius: 10,
              background: 'rgba(0,0,0,0.28)',
              border: '1px solid rgba(148,163,184,0.16)',
            }}
          >
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5, color: 'var(--text, #f8fafc)' }}>
              {revealAdmin ? user?.login : maskEmail(user?.login ?? '')}
            </div>
            <button
              type="button"
              className="btn"
              style={{ height: 30, fontSize: 11.5 }}
              onClick={() => setRevealAdmin((v) => !v)}
            >
              {revealAdmin ? <EyeOff size={13} /> : <Eye size={13} />}
              <span>{revealAdmin ? 'Hide' : 'Show'}</span>
            </button>
          </div>
        </section>
      )}
    </>
  );
}
