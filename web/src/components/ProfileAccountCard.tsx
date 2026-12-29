import { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Github, LogOut, Mail, ShieldCheck, Smartphone } from 'lucide-react';

interface AuthMeUser {
  id: string;
  login: string;
  displayName?: string;
  email?: string;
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
  return `${local.slice(0, 2)}••••••@${domain}`;
}

interface LinkedInstallation {
  installationId: string;
  accountLogin: string;
  accountType: string;
}

/**
 * Unified Profile & Account details rendered below Profile preferences.
 * Shows real GitHub avatar, name, @login, email, active session count, Log out,
 * and Log out from all devices. Also reflects a linked GitHub App installation
 * even during an isolated Super Admin session.
 */
export function ProfileAccountCard() {
  const [user, setUser] = useState<AuthMeUser | null>(null);
  const [activeSessions, setActiveSessions] = useState<number>(0);
  const [linkedApp, setLinkedApp] = useState<{ inst: LinkedInstallation; manageUrl: string; repoCount: number } | null>(null);
  const [revealAdmin, setRevealAdmin] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const headers = authHeaders();
    fetch('/api/auth/me', { headers })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { authenticated?: boolean; user?: AuthMeUser | null; activeSessions?: number } | null) => {
        if (d?.authenticated && d.user) {
          setUser(d.user);
          setActiveSessions(Number(d.activeSessions ?? 1));
        }
      })
      .catch(() => {});
    fetch('/api/github-app/status', { headers })
      .then((r) => (r.ok ? r.json() : null))
      .then(async (st: { installations?: LinkedInstallation[]; manageUrl?: string; installUrl?: string } | null) => {
        const inst = st?.installations?.[0];
        if (!inst) return;
        let repoCount = 0;
        try {
          const rr = await fetch('/api/github-app/repos', { headers });
          if (rr.ok) {
            const rd = (await rr.json()) as { repos?: unknown[] };
            repoCount = Array.isArray(rd.repos) ? rd.repos.length : 0;
          }
        } catch {
          // ignore
        }
        setLinkedApp({ inst, manageUrl: st?.manageUrl || st?.installUrl || '', repoCount });
      })
      .catch(() => {});
  }, []);

  async function handleLogout(allDevices: boolean) {
    if (allDevices && !window.confirm('Sign out from all devices and browsers?')) return;
    setBusy(true);
    try {
      await fetch(allDevices ? '/api/auth/logout-all' : '/api/auth/logout', {
        method: 'POST',
        headers: authHeaders(),
      });
      try {
        sessionStorage.removeItem('gateloom-session-token');
      } catch {
        // ignore storage errors
      }
      window.location.href = '/?auth=login';
    } finally {
      setBusy(false);
    }
  }

  const isAdmin = user?.role === 'super_admin';
  const isEmailOnlyAdmin = Boolean(isAdmin && user?.login.includes('@'));

  return (
    <>
      <section className="card" style={{ marginTop: 14 }}>
        <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Github size={18} /> GitHub Account
        </h2>
        {user && !isEmailOnlyAdmin ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.login}
                    width={46}
                    height={46}
                    style={{ borderRadius: 12, border: '1px solid rgba(148,163,184,0.22)' }}
                  />
                ) : linkedApp ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  background: 'rgba(56,189,248,0.12)',
                  border: '1px solid rgba(56,189,248,0.25)',
                  display: 'grid',
                  placeItems: 'center',
                  color: '#38bdf8',
                }}
              >
                <Github size={20} />
              </div>
              <div>
                <div style={{ fontSize: 14.5, fontWeight: 650, color: 'var(--text, #f8fafc)' }}>
                  @{linkedApp.inst.accountLogin}
                </div>
                <div className="muted" style={{ fontSize: 12 }}>
                  {linkedApp.repoCount} repositor{linkedApp.repoCount === 1 ? 'y' : 'ies'} connected · GitHub App
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="ghs-pill ghs-pill-ok">
                <CheckCircle2 size={12} /> Connected
              </span>
              {linkedApp.manageUrl && (
                <a href={linkedApp.manageUrl} target="_blank" rel="noopener noreferrer" className="btn" style={{ textDecoration: 'none', height: 32, fontSize: 12 }}>
                  Manage repos
                </a>
              )}
            </div>
          </div>
        ) : (
                  <div
                    style={{
                      width: 46,
                      height: 46,
                      borderRadius: 12,
                      background: 'rgba(56,189,248,0.12)',
                      border: '1px solid rgba(56,189,248,0.25)',
                      display: 'grid',
                      placeItems: 'center',
                      color: '#38bdf8',
                    }}
                  >
                    <Github size={22} />
                  </div>
                )}
                <div>
                  <div style={{ fontSize: 15, fontWeight: 650, color: 'var(--text, #f8fafc)' }}>
                    {user.displayName || user.login}
                  </div>
                  <div className="muted" style={{ fontSize: 12 }}>
                    @{user.login} · <strong style={{ textTransform: 'uppercase' }}>{user.plan ?? 'free'}</strong>
                  </div>
                  {user.email && (
                    <div className="muted" style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 5, marginTop: 2 }}>
                      <Mail size={11} /> {user.email}
                    </div>
                  )}
                </div>
              </div>
              <span className="ghs-pill ghs-pill-ok">
                <CheckCircle2 size={12} /> Connected
              </span>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 10,
                paddingTop: 12,
                borderTop: '1px solid rgba(148,163,184,0.14)',
              }}
            >
              <span className="muted" style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Smartphone size={13} /> {activeSessions} active session{activeSessions === 1 ? '' : 's'}
              </span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn" disabled={busy} onClick={() => void handleLogout(false)}>
                  <LogOut size={13} /> Log out
                </button>
                <button type="button" className="btn" disabled={busy} onClick={() => void handleLogout(true)}>
                  <LogOut size={13} /> Log out from all devices
                </button>
              </div>
            </div>
          </div>
        ) : linkedApp ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  background: 'rgba(56,189,248,0.12)',
                  border: '1px solid rgba(56,189,248,0.25)',
                  display: 'grid',
                  placeItems: 'center',
                  color: '#38bdf8',
                }}
              >
                <Github size={20} />
              </div>
              <div>
                <div style={{ fontSize: 14.5, fontWeight: 650, color: 'var(--text, #f8fafc)' }}>
                  @{linkedApp.inst.accountLogin}
                </div>
                <div className="muted" style={{ fontSize: 12 }}>
                  {linkedApp.repoCount} repositor{linkedApp.repoCount === 1 ? 'y' : 'ies'} connected · GitHub App
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="ghs-pill ghs-pill-ok">
                <CheckCircle2 size={12} /> Connected
              </span>
              {linkedApp.manageUrl && (
                <a href={linkedApp.manageUrl} target="_blank" rel="noopener noreferrer" className="btn" style={{ textDecoration: 'none', height: 32, fontSize: 12 }}>
                  Manage repos
                </a>
              )}
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div className="muted" style={{ fontSize: 12.5, lineHeight: 1.5 }}>
              {isEmailOnlyAdmin
                ? 'Your GitHub account is separate from your Super Admin session. Connect GitHub anytime to link repositories.'
                : 'Sign in with GitHub to display your profile, email, avatar, and synced repositories.'}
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
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              marginTop: 12,
              paddingTop: 12,
              borderTop: '1px solid rgba(148,163,184,0.14)',
            }}
          >
            <span className="muted" style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Smartphone size={13} /> {activeSessions} active session{activeSessions === 1 ? '' : 's'}
            </span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn" disabled={busy} onClick={() => void handleLogout(false)}>
                <LogOut size={13} /> Log out
              </button>
              <button type="button" className="btn" disabled={busy} onClick={() => void handleLogout(true)}>
                <LogOut size={13} /> Log out from all devices
              </button>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
