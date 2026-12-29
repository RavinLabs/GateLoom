import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Github, HardDrive, LogOut, RefreshCw } from 'lucide-react';
import './githubSettings.css';

interface AuthMe {
  authenticated: boolean;
  user: { id: string; login: string; role: string; plan?: string } | null;
}

interface GitHubAppStatus {
  configured: boolean;
  slug: string;
  installUrl: string;
  manageUrl?: string;
  installations: Array<{ installationId: string; accountLogin: string; accountType: string }>;
}

function authHeaders(): Record<string, string> {
  try {
    const token = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('gateloom-session-token') : null;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

/**
 * Clean GitHub Account & Repository Access panel in Settings.
 * Replaces legacy host `gh` CLI detection — SaaS users authenticate with GitHub and manage
 * isolated per-account repository access via the GateLoom GitHub App.
 */
export function GitHubSettings() {
  const [me, setMe] = useState<AuthMe | null>(null);
  const [appStatus, setAppStatus] = useState<GitHubAppStatus | null>(null);
  const [repoCount, setRepoCount] = useState<number>(0);
  const [authRequired, setAuthRequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const isDesktop = Boolean((window as { gateloomDesktop?: { isDesktop?: boolean } }).gateloomDesktop?.isDesktop);

  const refresh = useCallback(async () => {
    setBusy(true);
    setNotice(null);
    try {
      const headers = authHeaders();
      const [cfgRes, meRes, appRes] = await Promise.all([
        fetch('/api/auth/config'),
        fetch('/api/auth/me', { headers }),
        fetch('/api/github-app/status', { headers }),
      ]);
      if (cfgRes.ok) {
        const cfg = (await cfgRes.json()) as { authRequired?: boolean };
        setAuthRequired(Boolean(cfg.authRequired));
      }
      if (meRes.ok) {
        setMe((await meRes.json()) as AuthMe);
      }
      if (appRes.ok) {
        const st = (await appRes.json()) as GitHubAppStatus;
        setAppStatus(st);
        if (st.installations.length > 0) {
          const rRes = await fetch('/api/github-app/repos', { headers });
          if (rRes.ok) {
            const rData = (await rRes.json()) as { repos?: unknown[] };
            setRepoCount(Array.isArray(rData.repos) ? rData.repos.length : 0);
          }
        } else {
          setRepoCount(0);
        }
      }
    } catch {
      setNotice('Could not reach authentication server.');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function handleSignOut() {
    setBusy(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST', headers: authHeaders() });
      try {
        sessionStorage.removeItem('gateloom-session-token');
      } catch {
        // ignore storage errors
      }
      setMe({ authenticated: false, user: null });
      setRepoCount(0);
      setNotice('Signed out.');
    } finally {
      setBusy(false);
    }
  }

  const isGitHubLinked = Boolean(me?.authenticated && me.user && !me.user.login.includes('@'));

  return (
    <section className="card ghs-card">
      <div className="ghs-head">
        <div className="ghs-head-left">
          <Github size={20} style={{ color: '#38bdf8' }} />
          <div>
            <h2>GitHub Connection</h2>
            <div className="ghs-sub">
              {isGitHubLinked && me?.user
                ? `Signed in as @${me.user.login}`
                : authRequired
                  ? 'Sign in with GitHub to access your isolated workspace and repositories.'
                  : 'Connect your GitHub account for synced repositories and pull requests.'}
            </div>
          </div>
        </div>
        <div className="ghs-head-right" style={{ gap: 8, flexShrink: 0 }}>
          {isGitHubLinked && me?.user && (
            <span
              className="ghs-pill ghs-pill-ok"
              style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
            >
              <CheckCircle2 size={12} style={{ flexShrink: 0 }} /> @{me.user.login}
            </span>
          )}
          <button className="btn" onClick={() => void refresh()} disabled={busy}>
            <RefreshCw size={13} /> Refresh
          </button>
        </div>
      </div>

      {isGitHubLinked && me?.user ? (
        <div
          style={{
            padding: '14px 16px',
            borderRadius: 12,
            background: 'rgba(255,255,255,0.025)',
            border: '1px solid rgba(148,163,184,0.16)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text, #f8fafc)' }}>
              {repoCount > 0 ? `${repoCount} repository(s) connected` : 'No repositories connected yet'}
            </div>
            <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
              Account-isolated access — browse live files and open PRs straight from the Files tab.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {appStatus?.configured && (appStatus.manageUrl || appStatus.installUrl) && (
              <a
                href={repoCount > 0 ? (appStatus.manageUrl || appStatus.installUrl) : appStatus.installUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
                style={{ textDecoration: 'none' }}
              >
                <Github size={14} /> {repoCount > 0 ? 'Manage repositories' : 'Select repositories'} <ExternalLink size={12} />
              </a>
            )}
            <button className="btn" onClick={() => void handleSignOut()} disabled={busy}>
              <LogOut size={13} /> Sign out
            </button>
          </div>
        </div>
      ) : (
        <div
          style={{
            padding: '14px 16px',
            borderRadius: 12,
            background: 'rgba(255,255,255,0.025)',
            border: '1px solid rgba(148,163,184,0.16)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <p className="muted" style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5 }}>
            No personal access tokens or SSH keys needed. Sign in with GitHub once to automatically connect your selected repositories.
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <a
              href="/api/auth/github/start?client=web"
              className="btn btn-primary"
              style={{ textDecoration: 'none' }}
            >
              <Github size={14} /> Sign in with GitHub
            </a>
          </div>
        </div>
      )}

      {isDesktop && !authRequired && (
        <div
          style={{
            marginTop: 12,
            padding: '11px 14px',
            borderRadius: 10,
            background: 'rgba(16,185,129,0.07)',
            border: '1px solid rgba(16,185,129,0.22)',
            display: 'flex',
            alignItems: 'center',
            gap: 9,
            fontSize: 12,
            color: '#a7f3d0',
          }}
        >
          <HardDrive size={15} style={{ flexShrink: 0 }} />
          <span>
            <strong>Offline Desktop Mode:</strong> Open any local folder in the Files tab — GateLoom detects its <code>.git</code> remote automatically, and Composer agents can push via your PC&apos;s own <code>gh</code> CLI with zero login needed.
          </span>
        </div>
      )}

      {notice && <div className="muted" style={{ marginTop: 10, fontSize: 12 }}>{notice}</div>}
    </section>
  );
}
