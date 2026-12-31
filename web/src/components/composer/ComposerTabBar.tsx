import { Check, Copy, Download, PanelLeft, PanelLeftClose, Plus, X } from 'lucide-react';
import type { ComposerSession } from '../../lib/composerSessions.ts';
import { SessionStatusGrid, type SessionRunStatus } from './SessionStatusGrid.tsx';

interface ComposerTabBarProps {
  historyOpen: boolean;
  onToggleHistory: () => void;
  openTabIds: string[];
  sessions: ComposerSession[];
  currentSessionId: string;
  sessionTitle: string;
  busyMap: Record<string, boolean>;
  statusMap: Record<string, SessionRunStatus>;
  sessionIdCopied: boolean;
  hasMessages: boolean;
  onSelectSession: (id: string) => void;
  onCloseTab: (id: string) => void;
  onNewSession: () => void;
  onCopySessionId: () => void;
  onExportSession: () => void;
}

/**
 * Top tab bar for Composer: history drawer toggle, isolated multi-session tabs
 * with 4×4 Loom-Orbit status indicators, new-tab, copy Session ID, and export buttons.
 */
export function ComposerTabBar({
  historyOpen,
  onToggleHistory,
  openTabIds,
  sessions,
  currentSessionId,
  sessionTitle,
  busyMap,
  statusMap,
  sessionIdCopied,
  hasMessages,
  onSelectSession,
  onCloseTab,
  onNewSession,
  onCopySessionId,
  onExportSession,
}: ComposerTabBarProps) {
  return (
    <div className="composer-tab-row" style={{ overflowX: 'auto', minWidth: 0, flexWrap: 'nowrap' }}>
      <button
        type="button"
        className="composer-new-btn"
        title={historyOpen ? 'Hide session history' : 'Show session history'}
        aria-label={historyOpen ? 'Hide session history' : 'Show session history'}
        aria-pressed={historyOpen}
        onClick={onToggleHistory}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 28,
          height: 28,
          borderRadius: 8,
          flexShrink: 0,
          border: `1px solid ${historyOpen ? 'rgba(56,189,248,0.45)' : 'var(--border)'}`,
          background: historyOpen ? 'rgba(56,189,248,0.12)' : 'rgba(255,255,255,0.03)',
          color: historyOpen ? '#e0f2fe' : 'var(--muted)',
          transition: 'background 0.16s ease, border-color 0.16s ease, color 0.16s ease',
        }}
      >
        {historyOpen ? <PanelLeftClose size={14} /> : <PanelLeft size={14} />}
      </button>
      {openTabIds.map((tabId) => {
        const tabSession = sessions.find((s) => s.id === tabId);
        const isActive = tabId === currentSessionId;
        const label = tabSession?.title || (isActive ? sessionTitle : 'New session');
        const tabStatus: SessionRunStatus = busyMap[tabId] ? 'running' : (statusMap[tabId] ?? 'idle');
        const tabBorder =
          tabStatus === 'running'
            ? 'rgba(56,189,248,0.65)'
            : tabStatus === 'error'
              ? 'rgba(248,113,113,0.55)'
              : tabStatus === 'stopped'
                ? 'rgba(251,191,36,0.5)'
                : tabStatus === 'done'
                  ? 'rgba(74,222,128,0.5)'
                  : isActive
                    ? 'rgba(56,189,248,0.45)'
                    : undefined;
        return (
          <div
            key={tabId}
            className="composer-session-tab"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              cursor: 'pointer',
              flexShrink: 0,
              opacity: isActive || tabStatus === 'running' ? 1 : 0.72,
              borderColor: tabBorder,
              background: isActive ? undefined : 'transparent',
            }}
            onClick={() => {
              if (tabId !== currentSessionId) onSelectSession(tabId);
            }}
            title={`${label} (${tabId}) · ${tabStatus}`}
          >
            <img src="/logo.svg" alt="" width={14} height={14} className="composer-tab-logo" />
            <SessionStatusGrid status={tabStatus} size={11} />
            <span style={{ maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
            {openTabIds.length > 1 && (
              <button
                type="button"
                aria-label={`Close tab ${label}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseTab(tabId);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 16,
                  height: 16,
                  padding: 0,
                  border: 'none',
                  borderRadius: 4,
                  background: 'transparent',
                  color: 'var(--muted)',
                  cursor: 'pointer',
                }}
              >
                <X size={11} />
              </button>
            )}
          </div>
        );
      })}
      <button
        type="button"
        className="composer-new-btn"
        title="New session tab"
        aria-label="New session"
        onClick={onNewSession}
      >
        <Plus size={14} />
      </button>
      <button
        type="button"
        className="composer-new-btn"
        title={`Copy session ID: ${currentSessionId}`}
        aria-label="Copy session ID"
        onClick={onCopySessionId}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, width: 'auto', padding: '0 7px', borderRadius: 7, fontFamily: 'var(--font-mono)', fontSize: 10 }}
      >
        {sessionIdCopied ? <Check size={11} style={{ color: '#4ade80' }} /> : <Copy size={11} />}
        <span>{sessionIdCopied ? 'Copied' : currentSessionId.slice(0, 10)}</span>
      </button>
      <button
        type="button"
        className="composer-new-btn"
        title="Export transcript (.md)"
        aria-label="Export transcript"
        onClick={onExportSession}
        disabled={!hasMessages}
        style={{ opacity: hasMessages ? 1 : 0.45 }}
      >
        <Download size={13} />
      </button>
    </div>
  );
}
