import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Download,
  Eraser,
  Github,
  LogOut,
  RefreshCw,
  Search,
  Server,
  Shield,
  ShieldCheck,
  Trash2,
  Unlink,
  UserCheck,
  UserX,
} from 'lucide-react';
import { CustomSelect } from '../ui/CustomSelect.tsx';
import { formatBytes } from '../overview/overviewUtils.ts';
import './adminPanel.css';

interface AdminUserRow {
  id: string;
  login: string;
  displayName?: string;
  email?: string;
  avatarUrl: string;
  role: 'user' | 'super_admin';
  plan: 'free' | 'pro' | 'team';
  suspended: boolean;
  scanCount: number;
  storageBytes?: number;
  activeSessions?: number;
  installationCount?: number;
  createdAt: string;
  lastLoginAt: string;
}

interface AdminInstallationRow {
  installationId: string;
  userId: string;
  ownerLogin: string | null;
  accountLogin: string;
  accountType: string;
  createdAt: string;
}

interface AdminAuditRow {
  id: number;
  userId: string | null;
  action: string;
  requestId: string | null;
  ts: string;
}

interface AdminSystemInfo {
  nodeVersion: string;
  platform: string;
  uptimeSec: number;
  rssBytes: number;
  heapUsedBytes: number;
  dbSizeBytes: number;
  authRequired: boolean;
  localPathsAllowed: boolean;
  oauthConfigured: boolean;
  githubAppConfigured: boolean;
  adminAuthConfigured: boolean;
  serverTime: string;
}

interface AdminOverview {
  totalUsers: number;
  activeSessions: number;
  suspendedUsers: number;
  totalScans?: number;
  totalStorageBytes?: number;
  totalInstallations?: number;
  users: AdminUserRow[];
  installations?: AdminInstallationRow[];
  recentEvents: AdminAuditRow[];
  system?: AdminSystemInfo;
}

type AdminTab = 'users' | 'apps' | 'system' | 'logs';
type UserFilter = 'all' | 'active' | 'suspended' | 'admins';

function bearerHeaders(): Record<string, string> {
  try {
    const token = sessionStorage.getItem('gateloom-session-token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec % 60}s`;
  return `${sec}s`;
}

export function AdminPanel({ currentUserId }: { currentUserId?: string }) {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<AdminTab>('users');
  const [userFilter, setUserFilter] = useState<UserFilter>('all');
  const [query, setQuery] = useState('');
  const [browserL2, setBrowserL2] = useState(false);
  const [browserBusy, setBrowserBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/overview', { headers: bearerHeaders() });
      const json = (await res.json()) as AdminOverview & { error?: string };
      if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin overview');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    fetch('/api/browser/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((s: { level2Enabled?: boolean } | null) => {
        if (s && typeof s.level2Enabled === 'boolean') setBrowserL2(s.level2Enabled);
      })
      .catch(() => {});
  }, [load]);

  async function adminAction(url: string, init: RequestInit, okMessage: string) {
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(url, {
        ...init,
        headers: {
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...bearerHeaders(),
          ...(init.headers ?? {}),
        },
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      setNotice(okMessage);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    }
  }

  async function toggleBrowserL2() {
    setBrowserBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/browser-mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...bearerHeaders() },
        body: JSON.stringify({ enabled: !browserL2 }),
      });
      const json = (await res.json()) as { level2Enabled?: boolean; error?: string };
      if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      setBrowserL2(Boolean(json.level2Enabled));
      setNotice(`Live Browser Mode (Level 2) ${json.level2Enabled ? 'enabled' : 'disabled'}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle browser mode');
    } finally {
      setBrowserBusy(false);
    }
  }

  async function exportAuditJson() {
    setError(null);
    try {
      const res = await fetch('/api/admin/audit/export?limit=1000', { headers: bearerHeaders() });
      if (!res.ok) throw new Error(`Export failed (HTTP ${res.status})`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'gateloom-admin-audit.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export audit logs');
    }
  }

  const q = query.trim().toLowerCase();
  const filteredUsers = (data?.users ?? []).filter((u) => {
    if (userFilter === 'active' && u.suspended) return false;
    if (userFilter === 'suspended' && !u.suspended) return false;
    if (userFilter === 'admins' && u.role !== 'super_admin') return false;
    return !q || u.login.toLowerCase().includes(q) || u.id.toLowerCase().includes(q) || u.plan.includes(q) || (u.email ?? '').toLowerCase().includes(q);
  });
  const filteredApps = (data?.installations ?? []).filter(
    (a) => !q || a.accountLogin.toLowerCase().includes(q) || (a.ownerLogin ?? '').toLowerCase().includes(q) || a.installationId.includes(q),
  );
  const filteredLogs = (data?.recentEvents ?? []).filter(
    (ev) => !q || ev.action.toLowerCase().includes(q) || (ev.userId ?? '').toLowerCase().includes(q) || (ev.requestId ?? '').toLowerCase().includes(q),
  );

  const sys = data?.system;

  return (
    <section className="admin-page">
      <div className="admin-head">
        <div>
          <h2 className="admin-title">
            <Shield size={20} style={{ color: '#a78bfa' }} />
            <span>Super Admin Console</span>
          </h2>
          <p className="admin-sub">Manage accounts, roles, plans, sessions, GitHub App links, VPS health, and audit metadata.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn" onClick={() => void exportAuditJson()} style={{ borderRadius: 9 }}>
            <Download size={13} /> Export Audit
          </button>
          <button type="button" className="btn" onClick={() => void load()} disabled={loading} style={{ borderRadius: 9 }}>
            <RefreshCw size={13} /> {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </div>

      <div className="admin-privacy">
        <ShieldCheck size={16} style={{ flexShrink: 0 }} />
        <span>
          <strong>Metadata only:</strong> Admins can never view users’ LLM API keys, raw GitHub OAuth tokens, or repository source code.
        </span>
      </div>

      {error && <div className="banner banner-error" role="alert">{error}</div>}
      {notice && <div className="banner banner-ok" role="status">{notice}</div>}

      <div className="admin-kpis">
        <div className="admin-kpi">
          <span className="admin-kpi-val">{data?.totalUsers ?? '—'}</span>
          <span className="admin-kpi-lbl">Total Users</span>
        </div>
        <div className="admin-kpi">
          <span className="admin-kpi-val">{data?.activeSessions ?? '—'}</span>
          <span className="admin-kpi-lbl">Active Sessions</span>
        </div>
        <div className="admin-kpi">
          <span className="admin-kpi-val">{data?.suspendedUsers ?? '—'}</span>
          <span className="admin-kpi-lbl">Suspended</span>
        </div>
        <div className="admin-kpi">
          <span className="admin-kpi-val">{data?.totalScans ?? '—'}</span>
          <span className="admin-kpi-lbl">Stored Scans</span>
        </div>
        <div className="admin-kpi">
          <span className="admin-kpi-val">{data?.totalInstallations ?? 0}</span>
          <span className="admin-kpi-lbl">GitHub App Links</span>
        </div>
        <div className="admin-kpi">
          <span className="admin-kpi-val">{data?.recentEvents.length ?? '—'}</span>
          <span className="admin-kpi-lbl">Audit Events</span>
        </div>
      </div>

      <div className="admin-toolbar">
        <div className="admin-tabs" role="tablist" aria-label="Admin sections">
          <button type="button" role="tab" aria-selected={tab === 'users'} className={`admin-tab ${tab === 'users' ? 'admin-tab-active' : ''}`} onClick={() => setTab('users')}>
            Users ({data?.totalUsers ?? 0})
          </button>
          <button type="button" role="tab" aria-selected={tab === 'apps'} className={`admin-tab ${tab === 'apps' ? 'admin-tab-active' : ''}`} onClick={() => setTab('apps')}>
            GitHub Apps ({data?.totalInstallations ?? 0})
          </button>
          <button type="button" role="tab" aria-selected={tab === 'system'} className={`admin-tab ${tab === 'system' ? 'admin-tab-active' : ''}`} onClick={() => setTab('system')}>
            System &amp; Controls
          </button>
          <button type="button" role="tab" aria-selected={tab === 'logs'} className={`admin-tab ${tab === 'logs' ? 'admin-tab-active' : ''}`} onClick={() => setTab('logs')}>
            Audit Logs ({data?.recentEvents.length ?? 0})
          </button>
        </div>
        {tab !== 'system' && (
          <label className="admin-search">
            <Search size={13} className="muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tab === 'users' ? 'Search users…' : tab === 'apps' ? 'Search installations…' : 'Search events…'}
            />
          </label>
        )}
      </div>

      {tab === 'users' && (
        <>
          <div className="admin-filters" role="group" aria-label="Filter users">
            {(['all', 'active', 'suspended', 'admins'] as UserFilter[]).map((f) => (
              <button key={f} type="button" className={`admin-filter-chip ${userFilter === f ? 'active' : ''}`} onClick={() => setUserFilter(f)}>
                {f[0].toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Plan</th>
                  <th>Scans</th>
                  <th>Sessions</th>
                  <th>Apps</th>
                  <th>Status</th>
                  <th>Last Login</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => {
                  const isSelf = u.id === currentUserId;
                  return (
                    <tr key={u.id}>
                      <td>
                        <div className="admin-user-cell">
                          {u.avatarUrl && <img src={u.avatarUrl} alt="" className="admin-avatar" />}
                          <div>
                            <div style={{ fontWeight: 600 }}>@{u.login}</div>
                            <div className="muted" style={{ fontSize: 10.5, fontFamily: 'var(--font-mono)' }}>{u.id}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div style={{ minWidth: 112 }}>
                          <CustomSelect
                            ariaLabel={`Role for ${u.login}`}
                            value={u.role}
                            disabled={isSelf}
                            onChange={(val) =>
                              void adminAction(
                                `/api/admin/users/${encodeURIComponent(u.id)}/role`,
                                { method: 'POST', body: JSON.stringify({ role: val }) },
                                `Updated role for @${u.login} to ${val}.`,
                              )
                            }
                            options={[
                              { value: 'user', label: 'user' },
                              { value: 'super_admin', label: 'super admin' },
                            ]}
                          />
                        </div>
                      </td>
                      <td>
                        <div style={{ minWidth: 90 }}>
                          <CustomSelect
                            ariaLabel={`Plan for ${u.login}`}
                            value={u.plan}
                            onChange={(val) =>
                              void adminAction(
                                `/api/admin/users/${encodeURIComponent(u.id)}/plan`,
                                { method: 'POST', body: JSON.stringify({ plan: val }) },
                                `Updated plan for @${u.login} to ${val}.`,
                              )
                            }
                            options={[
                              { value: 'free', label: 'free' },
                              { value: 'pro', label: 'pro' },
                              { value: 'team', label: 'team' },
                            ]}
                          />
                        </div>
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)' }} title={formatBytes(u.storageBytes ?? 0)}>
                        {u.scanCount}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>{u.activeSessions ?? 0}</td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>{u.installationCount ?? 0}</td>
                      <td>
                        <span className={`admin-pill ${u.suspended ? 'admin-pill-bad' : 'admin-pill-ok'}`}>
                          {u.suspended ? 'suspended' : 'active'}
                        </span>
                      </td>
                      <td className="muted" style={{ fontSize: 11 }}>{new Date(u.lastLoginAt).toLocaleString()}</td>
                      <td>
                        <div className="admin-actions">
                          <button
                            type="button"
                            className="btn"
                            style={{ height: 26, padding: '0 7px', fontSize: 11, borderRadius: 7 }}
                            disabled={isSelf}
                            title={isSelf ? 'Use Profile logout-all for your own account' : 'Revoke all sessions'}
                            onClick={() => {
                              if (!window.confirm(`Force sign-out @${u.login} from all devices?`)) return;
                              void adminAction(
                                `/api/admin/users/${encodeURIComponent(u.id)}/revoke-sessions`,
                                { method: 'POST' },
                                `Revoked all sessions for @${u.login}.`,
                              );
                            }}
                          >
                            <LogOut size={12} />
                          </button>
                          <button
                            type="button"
                            className="btn"
                            style={{ height: 26, padding: '0 7px', fontSize: 11, borderRadius: 7 }}
                            disabled={u.scanCount === 0}
                            title="Purge stored scan metadata"
                            onClick={() => {
                              if (!window.confirm(`Purge all ${u.scanCount} stored scan(s) for @${u.login}?`)) return;
                              void adminAction(
                                `/api/admin/users/${encodeURIComponent(u.id)}/scans`,
                                { method: 'DELETE' },
                                `Purged scans for @${u.login}.`,
                              );
                            }}
                          >
                            <Eraser size={12} />
                          </button>
                          <button
                            type="button"
                            className="btn"
                            style={{ height: 26, padding: '0 8px', fontSize: 11, borderRadius: 7 }}
                            disabled={isSelf}
                            title={isSelf ? 'Cannot suspend yourself' : u.suspended ? 'Unsuspend user' : 'Suspend user'}
                            onClick={() =>
                              void adminAction(
                                `/api/admin/users/${encodeURIComponent(u.id)}/suspend`,
                                { method: 'POST', body: JSON.stringify({ suspended: !u.suspended }) },
                                `${u.suspended ? 'Unsuspended' : 'Suspended'} @${u.login}.`,
                              )
                            }
                          >
                            {u.suspended ? <UserCheck size={12} /> : <UserX size={12} />}
                            <span>{u.suspended ? 'Unsuspend' : 'Suspend'}</span>
                          </button>
                          <button
                            type="button"
                            className="btn"
                            style={{ height: 26, padding: '0 7px', fontSize: 11, borderRadius: 7, color: '#fca5a5' }}
                            disabled={isSelf}
                            title={isSelf ? 'Cannot delete yourself' : 'Delete user & metadata'}
                            onClick={() => {
                              if (!window.confirm(`Delete @${u.login}, their sessions, and all stored scan metadata?`)) return;
                              void adminAction(
                                `/api/admin/users/${encodeURIComponent(u.id)}`,
                                { method: 'DELETE' },
                                `Deleted @${u.login}.`,
                              );
                            }}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredUsers.length === 0 && (
                  <tr>
                    <td colSpan={9} className="muted" style={{ textAlign: 'center', padding: 24 }}>
                      No users match the current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'apps' && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>GitHub Account</th>
                <th>Type</th>
                <th>Installation ID</th>
                <th>Linked User</th>
                <th>Connected</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredApps.map((inst) => (
                <tr key={inst.installationId}>
                  <td style={{ fontWeight: 600 }}>@{inst.accountLogin}</td>
                  <td><span className="admin-pill">{inst.accountType}</span></td>
                  <td className="muted" style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>{inst.installationId}</td>
                  <td className="muted">{inst.ownerLogin ? `@${inst.ownerLogin}` : inst.userId}</td>
                  <td className="muted" style={{ fontSize: 11 }}>{new Date(inst.createdAt).toLocaleString()}</td>
                  <td>
                    <button
                      type="button"
                      className="btn"
                      style={{ height: 26, padding: '0 8px', fontSize: 11, borderRadius: 7, color: '#fca5a5' }}
                      onClick={() => {
                        if (!window.confirm(`Unlink GitHub App installation ${inst.installationId} (@${inst.accountLogin})?`)) return;
                        void adminAction(
                          `/api/admin/installations/${encodeURIComponent(inst.installationId)}`,
                          { method: 'DELETE' },
                          `Unlinked installation ${inst.installationId}.`,
                        );
                      }}
                    >
                      <Unlink size={12} /> Unlink
                    </button>
                  </td>
                </tr>
              ))}
              {filteredApps.length === 0 && (
                <tr>
                  <td colSpan={6} className="muted" style={{ textAlign: 'center', padding: 24 }}>
                    No GitHub App installations linked yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'system' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="admin-control-row">
            <div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>Live Browser Mode (Level 2)</div>
              <div className="muted" style={{ fontSize: 11.5 }}>
                Level 1 SSRF-safe HTTP/Header scanner is always enabled. Toggle Level 2 headless browser mode for SaaS users.
              </div>
            </div>
            <button
              type="button"
              className={`btn ${browserL2 ? 'btn-primary' : ''}`}
              disabled={browserBusy}
              onClick={() => void toggleBrowserL2()}
            >
              {browserBusy ? 'Saving…' : browserL2 ? 'Level 2: Enabled' : 'Level 2: Disabled'}
            </button>
          </div>

          <div className="admin-sys-grid">
            <div className="admin-sys-card">
              <h3 className="admin-sys-card-title"><Server size={14} /> VPS Runtime</h3>
              <div className="admin-kv"><span className="admin-kv-k">Node / Platform</span><span className="admin-kv-v">{sys ? `${sys.nodeVersion} · ${sys.platform}` : '—'}</span></div>
              <div className="admin-kv"><span className="admin-kv-k">Uptime</span><span className="admin-kv-v">{sys ? formatUptime(sys.uptimeSec) : '—'}</span></div>
              <div className="admin-kv"><span className="admin-kv-k">Memory RSS</span><span className="admin-kv-v">{sys ? formatBytes(sys.rssBytes) : '—'}</span></div>
              <div className="admin-kv"><span className="admin-kv-k">Heap Used</span><span className="admin-kv-v">{sys ? formatBytes(sys.heapUsedBytes) : '—'}</span></div>
            </div>
            <div className="admin-sys-card">
              <h3 className="admin-sys-card-title"><Activity size={14} /> Storage &amp; Data</h3>
              <div className="admin-kv"><span className="admin-kv-k">SQLite DB Size</span><span className="admin-kv-v">{sys ? formatBytes(sys.dbSizeBytes) : '—'}</span></div>
              <div className="admin-kv"><span className="admin-kv-k">Scan Payloads</span><span className="admin-kv-v">{formatBytes(data?.totalStorageBytes ?? 0)}</span></div>
              <div className="admin-kv"><span className="admin-kv-k">Stored Scans</span><span className="admin-kv-v">{data?.totalScans ?? 0}</span></div>
              <div className="admin-kv"><span className="admin-kv-k">Server Time</span><span className="admin-kv-v">{sys ? new Date(sys.serverTime).toLocaleTimeString() : '—'}</span></div>
            </div>
            <div className="admin-sys-card">
              <h3 className="admin-sys-card-title"><Github size={14} /> Security Flags</h3>
              <div className="admin-kv"><span className="admin-kv-k">Auth Required</span><span className={`admin-pill ${sys?.authRequired ? 'admin-pill-ok' : 'admin-pill-bad'}`}>{sys?.authRequired ? 'on' : 'off'}</span></div>
              <div className="admin-kv"><span className="admin-kv-k">Local Disk Paths</span><span className={`admin-pill ${sys?.localPathsAllowed ? 'admin-pill-bad' : 'admin-pill-ok'}`}>{sys?.localPathsAllowed ? 'allowed' : 'locked'}</span></div>
              <div className="admin-kv"><span className="admin-kv-k">GitHub OAuth</span><span className={`admin-pill ${sys?.oauthConfigured ? 'admin-pill-ok' : 'admin-pill-bad'}`}>{sys?.oauthConfigured ? 'ready' : 'missing'}</span></div>
              <div className="admin-kv"><span className="admin-kv-k">GitHub App</span><span className={`admin-pill ${sys?.githubAppConfigured ? 'admin-pill-ok' : 'admin-pill-bad'}`}>{sys?.githubAppConfigured ? 'ready' : 'missing'}</span></div>
            </div>
          </div>
        </div>
      )}

      {tab === 'logs' && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Action</th>
                <th>User ID</th>
                <th>Request ID</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.map((ev) => (
                <tr key={ev.id}>
                  <td className="muted" style={{ fontSize: 11 }}>{new Date(ev.ts).toLocaleString()}</td>
                  <td><code style={{ fontSize: 11 }}>{ev.action}</code></td>
                  <td className="muted" style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>{ev.userId ?? '—'}</td>
                  <td className="muted" style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5 }}>{ev.requestId ?? '—'}</td>
                </tr>
              ))}
              {filteredLogs.length === 0 && (
                <tr>
                  <td colSpan={4} className="muted" style={{ textAlign: 'center', padding: 24 }}>
                    No audit events found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
