import { useMemo, useState } from 'react';
import { Check, MessageSquare, Pencil, Search, Trash2, X } from 'lucide-react';
import type { ScanListItem } from '../api.ts';

export interface SessionHistoryItem {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messageCount: number;
}

export function ComposerSessionHistory({
  sessions,
  currentSessionId,
  history,
  onSelect,
  onRename,
  onDelete,
  onClose,
}: {
  sessions: SessionHistoryItem[];
  currentSessionId: string;
  history: ScanListItem[];
  onSelect: (id: string) => void;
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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter((s) => s.title.toLowerCase().includes(q) || s.id.toLowerCase().includes(q));
  }, [sessions, query]);

  return (
    <div
      role="region"
      aria-label="Composer Session History"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        padding: '10px 12px',
        margin: '0 12px 6px',
        borderRadius: 10,
        border: '1px solid var(--border)',
        background: 'rgba(15, 17, 22, 0.92)',
        maxHeight: 280,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ fontSize: 12, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <MessageSquare size={13} /> Session History ({sessions.length})
        </span>
        <button
          type="button"
          className="composer-new-btn"
          onClick={onClose}
          title="Close history"
          aria-label="Close session history"
        >
          <X size={13} />
        </button>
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
          placeholder="Search title or session ID…"
          aria-label="Search sessions"
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            outline: 'none',
            color: 'var(--text)',
            fontSize: 11.5,
          }}
        />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, overflowY: 'auto', minHeight: 0 }}>
        {filtered.length === 0 ? (
          <div style={{ fontSize: 11.5, color: 'var(--faint)', padding: '10px 4px', textAlign: 'center' }}>
            {query ? 'No matching sessions.' : 'No saved sessions yet.'}
          </div>
        ) : (
          filtered.map((s) => {
            const active = s.id === currentSessionId;
            const scans = scanCounts.get(s.id) ?? 0;
            const isEditing = editingId === s.id;
            return (
              <div
                key={s.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '6px 8px',
                  borderRadius: 7,
                  border: `1px solid ${active ? 'rgba(56,189,248,0.45)' : 'transparent'}`,
                  background: active ? 'rgba(56,189,248,0.08)' : 'rgba(255,255,255,0.02)',
                }}
              >
                {isEditing ? (
                  <form
                    style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}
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
                    <span style={{ fontSize: 12, fontWeight: 500, maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {s.title}
                    </span>
                    <span style={{ fontSize: 10, color: 'var(--faint)', fontFamily: 'var(--font-mono)' }}>
                      {s.id} · {s.messageCount} msg{s.messageCount === 1 ? '' : 's'}
                      {scans > 0 ? ` · ${scans} scan${scans === 1 ? '' : 's'}` : ''}
                    </span>
                  </button>
                )}

                {!isEditing && (
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="composer-new-btn"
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
          })
        )}
      </div>
    </div>
  );
}
