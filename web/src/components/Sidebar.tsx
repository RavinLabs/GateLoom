import { BarChart3, Blocks, FileSearch, GitBranch, History, ListChecks, ScrollText } from 'lucide-react';

export type AppView = 'overview' | 'findings' | 'graph' | 'diff' | 'audit' | 'history' | 'integrations';

const NAV: Array<{ view: AppView; label: string; icon: typeof BarChart3 }> = [
  { view: 'overview', label: 'Overview', icon: BarChart3 },
  { view: 'findings', label: 'Findings', icon: FileSearch },
  { view: 'graph', label: 'Blast-Radius Graph', icon: GitBranch },
  { view: 'diff', label: 'Verified Diff', icon: ListChecks },
  { view: 'audit', label: 'Audit Trail', icon: ScrollText },
  { view: 'history', label: 'Scan History', icon: History },
  { view: 'integrations', label: 'Integrations', icon: Blocks },
];

interface SidebarProps {
  view: AppView;
  onNavigate: (view: AppView) => void;
  llmMode: string | undefined;
  hasRun: boolean;
}

export function Sidebar({ view, onNavigate, llmMode, hasRun }: SidebarProps) {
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
          const disabled = !hasRun && v !== 'overview' && v !== 'history' && v !== 'integrations';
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
        <span className={`status-dot ${llmMode === 'live_llm' ? 'status-dot-live' : ''}`} />
        <span className={`badge ${llmMode === 'live_llm' ? 'badge-green' : 'badge-slate'}`}>
          {llmMode ?? 'checking...'}
        </span>
      </div>
    </aside>
  );
}
