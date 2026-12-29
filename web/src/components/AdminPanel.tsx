import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search, Shield, ShieldCheck, Trash2, UserCheck, UserX } from 'lucide-react';
import { CustomSelect } from './CustomSelect.tsx';
import './adminPanel.css';

interface AdminUserRow {
  id: string;
  login: string;
  avatarUrl: string;
  role: 'user' | 'super_admin';
  plan: 'free' | 'pro' | 'team';
  suspended: boolean;
  scanCount: number;
  createdAt: string;
  lastLoginAt: string;
}

interface AdminAuditRow {
  id: number;
  userId: string | null;
  action: string;
  requestId: string | null;
  ts: string;
}

interface AdminOverview {
  totalUsers: number;
  activeSessions: number;
  suspendedUsers: number;
  users: AdminUserRow[];
  recentEvents: AdminAuditRow[];
}

function bearerHeaders(): Record<string, string> {
  try {
    const token = sessionStorage.getItem('gateloom-session-token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

export function AdminPanel({ currentUserId }: { currentUserId?: string }) {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<'users' | 'logs'>('users');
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

  async function toggleBrowserL2() {
    setBrowserBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/browser-mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...bearerHeaders() },
        body: JSON.stringify({ enabled: !browserL2 }),
      });
      const json = (await res.json()) as { level2Enabled?: boolean; error?: string };
      if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      setBrowserL2(Boolean(json.level2Enabled));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle browser mode');
    } finally {
      setBrowserBusy(false);
    }
  }

  async function toggleSuspend(u: AdminUserRow) {
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(u.id)}/suspend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...bearerHeaders() },
        body: JSON.stringify({ suspended: !u.suspended }),
      });
      if (!res.ok) {
        const d = (await res.json()) as { error?: string };
        throw new Error(d.error ?? `HTTP ${res.status}`);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update suspension');
    }
  }

  async function updatePlan(u: AdminUserRow, plan: 'free' | 'pro' | 'team') {
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(u.id)}/plan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...bearerHeaders() },
        body: JSON.stringify({ plan }),
      });
      if (!res.ok) {
        const d = (await res.json()) as { error?: string };
        throw new Error(d.error ?? `HTTP ${res.status}`);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update plan');
    }
  }

  async function deleteUser(u: AdminUserRow) {
    if (!window.confirm(`Delete @${u.login}, their sessions, and all stored scan metadata?`)) return;
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(u.id)}`, {
        method: 'DELETE',
        headers: bearerHeaders(),
      });
      if (!res.ok) {
        const d = (await res.json()) as { error?: string };
        throw new Error(d.error ?? `HTTP ${res.status}`);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete user');
    }
  }

  const q = query.trim().toLowerCase();
  const filteredUsers = (data?.users ?? []).filter(
    (u) => !q || u.login.toLowerCase().includes(q) || u.id.includes(q) || u.plan.includes(q),
  );
  const filteredLogs = (data?.recentEvents ?? []).filter(
    (ev) => !q || ev.action.toLowerCase().includes(q) || (ev.userId ?? '').includes(q) || (ev.requestId ?? '').includes(q),
  );

  return (
    <section className="admin-page">
      <div className="admin-head">
        <div>
          <h2 className="admin-title">
            <Shield size={20} style={{ color: '#a78bfa' }} />
            <span>Super Admin Console</span>
          </h2>
          <p className="admin-sub">Manage accounts, plans, suspensions, and audit metadata across your GateLoom SaaS.</p>
        </div>
        <button className="btn" onClick={() => void load()} disabled={loading} style={{ borderRadius: 9 }}>
          <RefreshCw size={13} /> {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      <div className="admin-privacy">
        <ShieldCheck size={16} style={{ flexShrink: 0 }} />
        <span>
          <strong>Metadata only:</strong> Admins can never view users’ LLM API keys, raw GitHub OAuth tokens, or repository source code.
        </span>
      </div>

      {error && <div className="banner banner-error">{error}</div>}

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
          <span className="admin-kpi-val">{data?.recentEvents.length ?? '—'}</span>
          <span className="admin-kpi-lbl">Recent Audit Events</span>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border-strong)', background: 'var(--panel)', marginBottom: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 12.5, fontWeight: 600 }}>Live Browser Mode (Level 2)</div>
          <div className="muted" style={{ fontSize: 11 }}>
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

      <div className="admin-toolbar">
        <div className="admin-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'users'} className={`admin-tab ${tab === 'users' ? 'admin-tab-active' : ''}`} onClick={() => setTab('users')}>
            Users ({data?.totalUsers ?? 0})
          </button>
          <button type="button" role="tab" aria-selected={tab === 'logs'} className={`admin-tab ${tab === 'logs' ? 'admin-tab-active' : ''}`} onClick={() => setTab('logs')}>
            Audit Logs ({data?.recentEvents.length ?? 0})
          </button>
        </div>
        <label className="admin-search">
          <Search size={13} className="muted" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tab === 'users' ? 'Search users…' : 'Search events…'} />
        </label>
      </div>

      {tab === 'users' ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Plan</th>
                <th>Scans</th>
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
                      <span className={`admin-pill ${u.role === 'super_admin' ? 'admin-pill-admin' : ''}`}>
                        {u.role === 'super_admin' ? 'super admin' : 'user'}
                      </span>
                    </td>
                    <td>
                      <div style={{ minWidth: 92 }}>
                        <CustomSelect
                          ariaLabel={`Plan for ${u.login}`}
                          value={u.plan}
                          onChange={(val) => void updatePlan(u, val as 'free' | 'pro' | 'team')}
                          options={[
                            { value: 'free', label: 'free' },
                            { value: 'pro', label: 'pro' },
                            { value: 'team', label: 'team' },
                          ]}
                        />
                      </div>
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>{u.scanCount}</td>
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
                          style={{ height: 26, padding: '0 8px', fontSize: 11, borderRadius: 7 }}
                          disabled={isSelf}
                          title={isSelf ? 'Cannot suspend yourself' : u.suspended ? 'Unsuspend user' : 'Suspend user'}
                          onClick={() => void toggleSuspend(u)}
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
                          onClick={() => void deleteUser(u)}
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
                  <td colSpan={7} className="muted" style={{ textAlign: 'center', padding: 24 }}>
                    No users found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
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
