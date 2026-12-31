import { useMemo, useState } from 'react';
import { Check, MessageSquare, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { ScanListItem } from '../../api/api.ts';
import { SessionStatusGrid, type SessionRunStatus } from './SessionStatusGrid.tsx';

export interface SessionHistoryItem {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messageCount: number;
}

type GroupKey = 'Current' | 'Today' | 'Yesterday' | 'Last 7 days' | 'Older';

function groupForSession(s: SessionHistoryItem, currentSessionId: string, now: number): GroupKey {
  if (s.id === currentSessionId) return 'Current';
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const todayMs = startOfToday.getTime();
  const dayMs = 24 * 60 * 60 * 1000;
  if (s.updatedAt >= todayMs) return 'Today';
  if (s.updatedAt >= todayMs - dayMs) return 'Yesterday';
  if (s.updatedAt >= todayMs - 7 * dayMs) return 'Last 7 days';
  return 'Older';
}

const GROUP_ORDER: GroupKey[] = ['Current', 'Today', 'Yesterday', 'Last 7 days', 'Older'];

export function ComposerSessionHistory({
  sessions,
  currentSessionId,
  statusMap,
  history,
  onSelect,
  onNew,
  onRename,
  onDelete,
  onClose,
}: {
  sessions: SessionHistoryItem[];
  currentSessionId: string;
  statusMap?: Record<string, SessionRunStatus>;
  history: ScanListItem[];
  onSelect: (id: string) => void;
  onNew?: () => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const scanCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const h of history) {
      if (h.sessionId) map.set(h.sessionId, (map.get(h.sessionId) ?? 0) + 1);
    }
    return map;
  }, [history]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? sessions.filter((s) => s.title.toLowerCase().includes(q) || s.id.toLowerCase().includes(q))
      : sessions;
    const now = Date.now();
    const map = new Map<GroupKey, SessionHistoryItem[]>();
    for (const s of list) {
      const k = groupForSession(s, currentSessionId, now);
      const arr = map.get(k) ?? [];
      arr.push(s);
      map.set(k, arr);
    }
    return GROUP_ORDER.filter((k) => (map.get(k)?.length ?? 0) > 0).map((k) => ({
      label: k,
      items: map.get(k) ?? [],
    }));
  }, [sessions, currentSessionId, query]);

  return (
    <aside
      role="region"
      aria-label="Composer Session History"
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: 266,
        flexShrink: 0,
        minHeight: 0,
        height: '100%',
        borderRadius: 10,
        border: '1px solid var(--border)',
        background: 'rgba(13, 15, 20, 0.94)',
        padding: '10px 10px 12px',
        gap: 8,
        boxSizing: 'border-box',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <span style={{ fontSize: 12, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <MessageSquare size={13} /> History ({sessions.length})
        </span>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
          {onNew && (
            <button
              type="button"
              className="composer-new-btn"
              onClick={onNew}
              title="New session"
              aria-label="New session from history"
            >
              <Plus size={13} />
            </button>
          )}
          <button
            type="button"
            className="composer-new-btn"
            onClick={onClose}
            title="Close history panel"
            aria-label="Close session history"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '5px 8px',
          borderRadius: 7,
          border: '1px solid var(--border)',
          background: 'rgba(255,255,255,0.03)',
        }}
      >
        <Search size={12} style={{ color: 'var(--faint)', flexShrink: 0 }} />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search title or ID…"
          aria-label="Search sessions"
          style={{
            flex: 1,
            minWidth: 0,
            background: 'transparent',
            border: 'none',
            outline: 'none',
            color: 'var(--text)',
            fontSize: 11.5,
          }}
        />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto', flex: 1, minHeight: 0, paddingRight: 2 }}>
        {grouped.length === 0 ? (
          <div style={{ fontSize: 11.5, color: 'var(--faint)', padding: '16px 4px', textAlign: 'center' }}>
            {query ? 'No matching sessions.' : 'No saved sessions yet.'}
          </div>
        ) : (
          grouped.map((group) => (
            <div key={group.label} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.07em',
                  color: 'var(--faint)',
                  padding: '2px 4px',
                }}
              >
                {group.label}
              </div>
              {group.items.map((s) => {
                const active = s.id === currentSessionId;
                const scans = scanCounts.get(s.id) ?? 0;
                const isEditing = editingId === s.id;
                const rowStatus = statusMap?.[s.id] ?? 'idle';
                const borderColor =
                  rowStatus === 'running'
                    ? 'rgba(56,189,248,0.55)'
                    : rowStatus === 'error'
                      ? 'rgba(248,113,113,0.45)'
                      : rowStatus === 'stopped'
                        ? 'rgba(251,191,36,0.42)'
                        : rowStatus === 'done'
                          ? 'rgba(74,222,128,0.42)'
                          : active
                            ? 'rgba(56,189,248,0.45)'
                            : 'transparent';
                return (
                  <div
                    key={s.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 6,
                      padding: '6px 8px',
                      borderRadius: 7,
                      border: `1px solid ${borderColor}`,
                      background: active ? 'rgba(56,189,248,0.09)' : 'rgba(255,255,255,0.02)',
                    }}
                  >
                    {isEditing ? (
                      <form
                        style={{ display: 'flex', alignItems: 'center', gap: 4, flex: 1, minWidth: 0 }}
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (draft.trim()) onRename(s.id, draft.trim());
                          setEditingId(null);
                        }}
                      >
                        <input
                          type="text"
                          value={draft}
                          onChange={(e) => setDraft(e.target.value)}
                          autoFocus
                          style={{
                            flex: 1,
                            minWidth: 0,
                            padding: '2px 6px',
                            borderRadius: 5,
                            border: '1px solid var(--accent)',
                            background: 'var(--bg)',
                            color: 'var(--text)',
                            fontSize: 11.5,
                          }}
                        />
                        <button type="submit" className="composer-new-btn" aria-label="Save rename">
                          <Check size={12} />
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelect(s.id)}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'flex-start',
                          gap: 2,
                          flex: 1,
                          minWidth: 0,
                          border: 'none',
                          background: 'transparent',
                          padding: 0,
                          cursor: 'pointer',
                          textAlign: 'left',
                          color: 'inherit',
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 500, maxWidth: '100%' }}>
                          <SessionStatusGrid status={rowStatus} size={11} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.title}</span>
                        </span>
                        <span style={{ fontSize: 10, color: 'var(--faint)', fontFamily: 'var(--font-mono)', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {s.messageCount}m{scans > 0 ? ` · ${scans}s` : ''} · {s.id.slice(0, 10)}
                        </span>
                      </button>
                    )}

                    {!isEditing && (
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
                        <button
                          type="button"
                          className="composer-new-btn"
                          style={{ width: 22, height: 22 }}
                          title="Rename session"
                          aria-label={`Rename ${s.title}`}
                          onClick={() => {
                            setEditingId(s.id);
                            setDraft(s.title);
                          }}
                        >
                          <Pencil size={11} />
                        </button>
                        <button
                          type="button"
                          className="composer-new-btn"
                          style={{ width: 22, height: 22 }}
                          title="Delete session"
                          aria-label={`Delete ${s.title}`}
                          onClick={() => onDelete(s.id)}
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
