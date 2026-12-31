import { useEffect, useState } from 'react';
import { clearLocalSessions } from '../../lib/composerSessions.ts';
import {
  BarChart3,
  FileSearch,
  GitBranch,
  ListChecks,
  LogOut,
  MessagesSquare,
  ScrollText,
  Settings,
  Shield,
} from 'lucide-react';
import { fetchGhStatus, validateGitHubToken, type GitHubUser } from '../../api/api.ts';
export type AppView =
  | 'overview'
  | 'composer'
  | 'findings'
  | 'graph'
  | 'diff'
  | 'audit'
  | 'history'
  | 'integrations'
  | 'settings'
  | 'admin';
const NAV: Array<{ view: AppView; label: string; icon: typeof BarChart3 }> = [
  { view: 'overview', label: 'Overview', icon: BarChart3 },
  { view: 'composer', label: 'Composer', icon: MessagesSquare },
  { view: 'findings', label: 'Findings', icon: FileSearch },
  { view: 'graph', label: 'Blast-Radius Graph', icon: GitBranch },
  { view: 'diff', label: 'Verified Diff', icon: ListChecks },
  { view: 'audit', label: 'Audit Trail', icon: ScrollText },
];
function GitHubIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
    </svg>
  );
}
interface SidebarProps {
  view: AppView;
  onNavigate: (view: AppView) => void;
  llmMode: string | undefined;
  version?: string;
  userRole?: string;
  hasRun: boolean;
  profileName?: string;
  rightOpen: boolean;
  onToggleRight: () => void;
  isDesktop?: boolean;
  canUseGitHub?: boolean;
  workMode?: 'github' | 'local';
  onWorkModeChange?: (mode: 'github' | 'local') => void;
}
export function Sidebar({
  view,
  onNavigate,
  llmMode,
  version,
  userRole,
  hasRun,
  profileName,
  isDesktop = false,
  canUseGitHub = false,
  workMode = 'github',
  onWorkModeChange,
}: SidebarProps) {
  const [ghUser, setGhUser] = useState<GitHubUser | null>(null);
  const [ghCliLogin, setGhCliLogin] = useState<string | null>(null);
  const [appLogin, setAppLogin] = useState<string | null>(null);
  const [sessionUser, setSessionUser] = useState<{ login: string; displayName?: string; avatarUrl?: string; role: string } | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  useEffect(() => {
    const token = sessionStorage.getItem('gateloom-github-token') ?? '';
    if (token) {
      validateGitHubToken(token)
        .then((u) => {
          setGhUser(u);
          setAvatarFailed(false);
        })
        .catch(() => setGhUser(null));
    }
    const bearer = sessionStorage.getItem('gateloom-session-token');
    const headers: Record<string, string> = bearer ? { Authorization: `Bearer ${bearer}` } : {};
    fetch('/api/auth/me', { headers })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { authenticated?: boolean; user?: { login: string; displayName?: string; avatarUrl?: string; role: string } | null } | null) => {
        if (d?.authenticated && d.user) setSessionUser(d.user);
        else setSessionUser(null);
      })
      .catch(() => { });
    fetch('/api/github-app/status', { headers })
      .then((r) => (r.ok ? r.json() : null))
      .then((st: { installations?: Array<{ accountLogin: string }> } | null) => {
        const login = st?.installations?.[0]?.accountLogin;
        setAppLogin(login || null);
      })
      .catch(() => { });
    if (isDesktop) {
      fetchGhStatus()
        .then((s) => {
          if (s.authenticated && s.login) setGhCliLogin(s.login);
          else setGhCliLogin(null);
        })
        .catch(() => { });
    } else {
      setGhCliLogin(null);
    }
  }, [view]);
  async function handleLogout() {
    if (sessionUser) {
      try {
        const bearer = sessionStorage.getItem('gateloom-session-token');
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: bearer ? { Authorization: `Bearer ${bearer}` } : {},
        });
      } catch {
        // Proceed clearing client session even if network call fails
      }
      sessionStorage.removeItem('gateloom-session-token');
      try {
        localStorage.removeItem('gateloom-session-token');
        void (window.gateloomDesktop as unknown as { clearSecureToken?: () => Promise<boolean> })?.clearSecureToken?.();
      } catch {
        // ignore storage errors
      }
    }
    sessionStorage.removeItem('gateloom-github-token');
    clearLocalSessions();
    setGhUser(null);
    setAvatarFailed(false);
    if (sessionUser) {
      window.location.href = '/';
    }
  }
  const oauthGhUser = sessionUser && !sessionUser.login.includes('@') ? sessionUser : null;
  const activeLogin = oauthGhUser?.login ?? appLogin ?? ghUser?.login ?? ghCliLogin ?? null;
  const displayName =
    oauthGhUser?.displayName ||
    activeLogin ||
    profileName?.trim() ||
    (sessionUser?.role === 'super_admin' ? 'Admin' : 'Guest');
  const subLabel = oauthGhUser
    ? `@${oauthGhUser.login}`
    : appLogin
      ? sessionUser?.role === 'super_admin'
        ? 'GitHub App · Admin'
        : 'GitHub connected'
      : ghUser
        ? 'GitHub connected'
        : ghCliLogin
          ? 'gh CLI active'
          : sessionUser?.role === 'super_admin'
            ? 'Super Admin'
            : 'Local session';
  const avatarSrc =
    oauthGhUser?.avatarUrl ||
    ghUser?.avatarUrl ||
    (activeLogin ? `https://github.com/${activeLogin}.png?size=64` : null);
  const profileUrl = activeLogin ? `https://github.com/${activeLogin}` : 'https://github.com';
  return (
    <aside className="sidebar">
      <div className="brand sidebar-brand">
        <img src="/logo.svg" alt="" width="26" height="26" className="brand-logo" />
        <h1>GateLoom</h1>
        <span className="pill">{version ? `v${version}` : '…'}</span>
      </div>
      {isDesktop && onWorkModeChange && (
        <div
          role="group"
          aria-label="Workspace mode"
          style={{
            position: 'relative',
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            alignItems: 'center',
            height: 30,
            padding: 2,
            margin: '0 2px 10px',
            borderRadius: 8,
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(148,163,184,0.16)',
            userSelect: 'none',
          }}
        >
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: 2,
              left: 2,
              width: 'calc(50% - 2px)',
              height: 'calc(100% - 4px)',
              borderRadius: 6,
              background: 'rgba(56,189,248,0.16)',
              border: '1px solid rgba(56,189,248,0.42)',
              transform: workMode === 'local' || !canUseGitHub ? 'translateX(100%)' : 'translateX(0%)',
              transition: 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)',
              pointerEvents: 'none',
            }}
          />
          {(['github', 'local'] as const).map((m) => {
            const locked = m === 'github' && !canUseGitHub;
            const active = (canUseGitHub ? workMode : 'local') === m;
            return (
              <button
                key={m}
                type="button"
                aria-pressed={active}
                disabled={locked}
                title={
                  locked
                    ? 'Sign in with GitHub to switch to GitHub App mode'
                    : m === 'github'
                      ? 'Use connected GitHub App repositories'
                      : 'Use local folder & git/gh CLI on this computer'
                }
                onClick={() => {
                  if (!locked) onWorkModeChange(m);
                }}
                style={{
                  position: 'relative',
                  zIndex: 1,
                  height: '100%',
                  border: 'none',
                  background: 'transparent',
                  color: locked ? '#475569' : active ? '#e0f2fe' : '#94a3b8',
                  fontSize: 11.5,
                  fontWeight: active ? 600 : 400,
                  cursor: locked ? 'not-allowed' : 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'color 0.16s ease',
                }}
              >
                {m === 'github' ? 'GitHub' : 'Local'}
              </button>
            );
          })}
        </div>
      )}
      <div className="sidebar-label">Workspace</div>
      <nav className="sidebar-nav">
        {NAV.map(({ view: v, label, icon: Icon }) => {
          const disabled = !hasRun && v !== 'overview' && v !== 'composer';
          return (
            <button
              key={v}
              className={`nav-btn ${view === v ? 'nav-btn-active' : ''}`}
              disabled={disabled}
              onClick={() => onNavigate(v)}
              title={disabled ? 'Run a scan first' : label}
            >
              <Icon size={16} /> {label}
            </button>
          );
        })}
        {userRole === 'super_admin' && (
          <>
            <div className="sidebar-label" style={{ marginTop: 12 }}>Admin</div>
            <button
              className={`nav-btn ${view === 'admin' ? 'nav-btn-active' : ''}`}
              onClick={() => onNavigate('admin')}
              title="Super Admin Console"
            >
              <Shield size={16} style={{ color: '#a78bfa' }} /> Admin
            </button>
          </>
        )}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-meta-row">
          <span className={`status-dot ${llmMode === 'live_llm' ? 'status-dot-live' : ''}`} />
          <span className="sidebar-mode-text">{llmMode ?? 'checking…'}</span>
          <a
            href={profileUrl}
            target="_blank"
            rel="noreferrer"
            className="sidebar-gh-link"
            title={activeLogin ? `Open @${activeLogin} on GitHub` : 'GitHub'}
            aria-label="GitHub"
          >
            <GitHubIcon size={14} />
          </a>
        </div>
        <div className="sidebar-profile-card">
          <div className="sidebar-avatar">
            {avatarSrc && !avatarFailed ? (
              <img src={avatarSrc} alt={displayName} onError={() => setAvatarFailed(true)} />
            ) : (
              <GitHubIcon size={16} />
            )}
          </div>
          <div className="sidebar-profile-info">
            <span className="sidebar-profile-name">{displayName}</span>
            <span className="sidebar-profile-sub">{subLabel}</span>
          </div>
          <div className="sidebar-profile-actions">
            <button
              className={`sidebar-icon-btn sidebar-gear-btn ${view === 'settings' ? 'sidebar-icon-btn-active' : ''}`}
              onClick={() => onNavigate('settings')}
              title="Settings"
              aria-label="Settings"
            >
              <Settings size={15} />
            </button>
            {(sessionUser || ghUser) && (
              <button
                className="sidebar-icon-btn sidebar-icon-btn-danger"
                onClick={() => void handleLogout()}
                title={sessionUser ? 'Log out' : 'Disconnect GitHub token'}
                aria-label="Log out"
              >
                <LogOut size={14} />
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
