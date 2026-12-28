import { ChevronRight, FileText, FolderTree, GitBranch, History, Info, MessagesSquare, ShieldCheck, SquareTerminal } from 'lucide-react';
import type { ScanRun } from '../api.ts';
import type { RsTab } from '../rightSidebarUtils.ts';
import type { AppView } from './Sidebar.tsx';

interface RsStartPageProps {
  run: ScanRun | null;
  onOpenSurface: (tab: RsTab) => void;
  onOpenView: (view: AppView) => void;
}

export function RsStartPage({ run, onOpenSurface, onOpenView }: RsStartPageProps) {
  const startCards: Array<{
    tab?: RsTab;
    view?: AppView;
    icon: typeof FolderTree;
    tint: string;
    title: string;
    desc: string;
  }> = [
    { tab: 'files', icon: FolderTree, tint: '#7dd3fc', title: 'Files', desc: run ? `${run.files.length} scanned file(s) — browse the workspace tree` : 'Browse scanned workspace files' },
    { tab: 'preview', icon: FileText, tint: '#c4b5fd', title: 'Preview', desc: 'Read a file with finding lines highlighted' },
    { tab: 'terminal', icon: SquareTerminal, tint: '#4ade80', title: 'Terminal', desc: 'Scan activity log, agent by agent' },
    { tab: 'details', icon: Info, tint: '#fbbf24', title: 'Details', desc: 'Scan metadata, agents and summary JSON' },
    { view: 'graph', icon: GitBranch, tint: '#f472b6', title: 'Blast-radius graph', desc: 'Visualize exposure paths across files' },
    { view: 'history', icon: History, tint: '#a1a1aa', title: 'History', desc: 'Reopen previous scans' },
    { view: 'composer', icon: MessagesSquare, tint: '#7dd3fc', title: 'Composer', desc: 'Operate GateLoom in natural language' },
  ];

  return (
              <div className="rs-start">
              <div className="rs-medallion"><ShieldCheck size={22} /></div>
              <h3>GateLoom Workspace</h3>
              <p className="muted">Choose a workspace surface to begin.</p>
              <div className="sidebar-label" style={{ marginTop: 18, marginBottom: 8 }}>Start</div>
              <div className="rs-cards">
                {startCards.map((c) => (
                  <button
                    key={c.title}
                    className="rs-card"
                    onClick={() => (c.tab ? onOpenSurface(c.tab) : c.view && onOpenView(c.view))}
                  >
                    <span className="rs-card-icon" style={{ color: c.tint, borderColor: `${c.tint}44`, background: `${c.tint}14` }}>
                      <c.icon size={17} />
                    </span>
                    <span className="rs-card-text">
                      <span className="rs-card-title">{c.title}</span>
                      <span className="rs-card-desc">{c.desc}</span>
                    </span>
                    <ChevronRight size={15} className="rs-card-chevron" />
                  </button>
                ))}
              </div>
    </div>
  );
}
