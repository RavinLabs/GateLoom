import { ChevronRight, FolderTree, Globe, History, Info, ShieldCheck } from 'lucide-react';
import type { ScanRun } from '../../api/api.ts';
import type { RsTab } from '../../lib/rightSidebarUtils.ts';
import type { AppView } from '../layout/Sidebar.tsx';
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
    { tab: 'files', icon: FolderTree, tint: '#7dd3fc', title: 'Files', desc: run ? `${run.files.length} scanned file(s) · browse & preview any format` : 'Browse repos or local folders — click any file to preview' },
    { tab: 'browser', icon: Globe, tint: '#4ade80', title: 'Browser', desc: 'Live URL view & SSRF-safe HTTP/TLS security header audit' },
    { tab: 'details', icon: Info, tint: '#fbbf24', title: 'Details', desc: 'Scan metadata, agents and summary JSON' },
    { tab: 'runs', icon: History, tint: '#38bdf8', title: 'Scan Runs', desc: 'Reopen saved security scans' },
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
