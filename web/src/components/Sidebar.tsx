import { BarChart3, Blocks, FileSearch, GitBranch, History, ListChecks, MessagesSquare, PanelRight, ScrollText, Settings } from 'lucide-react';

export type AppView = 'overview' | 'composer' | 'findings' | 'graph' | 'diff' | 'audit' | 'history' | 'integrations' | 'settings';

const NAV: Array<{ view: AppView; label: string; icon: typeof BarChart3 }> = [
  { view: 'overview', label: 'Overview', icon: BarChart3 },
  { view: 'composer', label: 'Composer', icon: MessagesSquare },
  { view: 'findings', label: 'Findings', icon: FileSearch },
  { view: 'graph', label: 'Blast-Radius Graph', icon: GitBranch },
  { view: 'diff', label: 'Verified Diff', icon: ListChecks },
  { view: 'audit', label: 'Audit Trail', icon: ScrollText },
  { view: 'history', label: 'Scan History', icon: History },
  { view: 'integrations', label: 'Integrations', icon: Blocks },
  { view: 'settings', label: 'Settings', icon: Settings },
];

interface SidebarProps {
  view: AppView;
  onNavigate: (view: AppView) => void;
  llmMode: string | undefined;
  hasRun: boolean;
  profileName?: string;
  rightOpen: boolean;
  onToggleRight: () => void;
}

export function Sidebar({ view, onNavigate, llmMode, hasRun, profileName, rightOpen, onToggleRight }: SidebarProps) {
  return (
    <aside className="sidebar">
      <div className="brand sidebar-brand">
        <img src="/logo.svg" alt="" width="26" height="26" className="brand-logo" />
        <h1>GateLoom</h1>
        <span className="pill">v0.1</span>
      </div>
      <div className="sidebar-label">Workspace</div>
      <nav className="sidebar-nav">
        {NAV.map(({ view: v, label, icon: Icon }) => {
          const disabled = !hasRun && v !== 'overview' && v !== 'composer' && v !== 'history' && v !== 'integrations' && v !== 'settings';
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
      </nav>
      <div className="sidebar-foot">
        <button
          className={`nav-btn ${rightOpen ? 'nav-btn-active' : ''}`}
          onClick={onToggleRight}
          aria-pressed={rightOpen}
          title="Toggle right sidebar (files / preview / terminal / details)"
        >
          <PanelRight size={16} /> Right panel
        </button>
        {profileName && <span className="sidebar-profile">{profileName}</span>}
        <span className={`status-dot ${llmMode === 'live_llm' ? 'status-dot-live' : ''}`} />
        <span className={`badge ${llmMode === 'live_llm' ? 'badge-green' : 'badge-slate'}`}>
          {llmMode ?? 'checking...'}
        </span>
      </div>
    </aside>
  );
}
