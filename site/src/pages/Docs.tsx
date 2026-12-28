import { Link, useOutletContext } from 'react-router-dom';
import { FileText, BookOpen, Code, ArrowRight, Play, Zap } from 'lucide-react';

interface LayoutContext {
  observe: (el: HTMLElement | null, id: string) => void;
  revealed: Set<string>;
  setRevealed: (v: Set<string>) => void;
}

const observe = (delay: number) => (el: HTMLElement | null) => {
  const ctx = useOutletContext<LayoutContext>();
  if (ctx) ctx.observe(el, `docs-${delay}`);
};

interface DocSection {
  title: string;
  desc: string;
  icon: JSX.Element;
  color: string;
  items: DocItem[];
}

interface DocItem {
  title: string;
  href: string;
  external?: boolean;
  desc?: string;
}

export function DocsPage() {
  const sections: DocSection[] = [
    {
      title: 'Get started',
      desc: 'Install, build, and run your first scan.',
      icon: <Play size={20} className="text-accent" />,
      color: 'text-accent',
      items: [
        { title: 'Quick Start (no Docker)', href: '#quickstart', desc: 'cd server && npm install && npm test' },
        { title: 'Electron Desktop App', href: '#desktop', desc: 'Standalone window + embedded server + tray' },
        { title: 'CLI & TUI', href: '#cli', desc: 'gateloom scan / tui / history / doctor' },
        { title: 'Docker / Render deploy', href: '#docker', desc: 'Single-container cloud deploy' },
        { title: 'GitHub Releases', href: 'https://github.com/RavinLabs/GateLoom/releases/latest', external: true, desc: 'Download binaries' },
      ],
    },
    {
      title: 'Architecture & rules',
      desc: 'How the deterministic pipeline works.',
      icon: <Zap size={20} className="text-amber-400" />,
      color: 'text-amber-400',
      items: [
        { title: 'System architecture', href: '/architecture', desc: 'Design principle & pipeline stages' },
        { title: 'Rule catalog (GH/DF/DC)', href: '#rules', desc: 'All deterministic rule IDs & severities' },
        { title: 'Cross-file risk chains', href: '#chains', desc: 'CF-001 – CF-003 explained' },
        { title: 'SHA-256 audit receipts', href: '#audit', desc: 'Tamper-evident audit bundle' },
      ],
    },
    {
      title: 'API surface',
      desc: 'REST endpoints the server exposes.',
      icon: <Code size={20} className="text-cyan-400" />,
      color: 'text-cyan-400',
      items: [
        { title: 'GET /api/health', href: '#health', desc: 'Liveness + LLM mode' },
        { title: 'POST /api/scans', href: '#scans', desc: 'Run a scan from GitHub URL or local path' },
        { title: 'GET /api/scans/:id', href: '#scan', desc: 'Full run payload & findings' },
        { title: 'GET /api/scans/:id/diff', href: '#diff', desc: 'Download verified git diff' },
        { title: 'GET /api/scans/:id/audit', href: '#audit-api', desc: 'Download SHA-256 audit receipt' },
        { title: 'POST /mcp', href: '#mcp', desc: 'Stateless Streamable HTTP MCP endpoint' },
      ],
    },
    {
      title: 'Reference & legal',
      desc: 'Standards, compliance, and contributing.',
      icon: <BookOpen size={20} className="text-green-400" />,
      color: 'text-green-400',
      items: [
        { title: 'ENGINEERING.md', href: '#engineering', desc: '≤250 lines/file, build+test gate' },
        { title: 'UPGRADE_PLAN.md', href: '#plan', desc: 'Milestones M0–M7' },
        { title: 'COMPARISON.md', href: '#comparison', desc: 'Honest tool comparison' },
        { title: 'SECURITY.md', href: '#security', desc: 'Security boundaries & reporting' },
        { title: 'CONTRIBUTING.md', href: '#contributing', desc: 'Local dev, test, build' },
        { title: 'LICENSE (MIT)', href: 'https://github.com/RavinLabs/GateLoom/blob/main/LICENSE', external: true, desc: 'Open source license' },
      ],
    },
  ];

  return (
    <div className="space-y-16">
      <section className="pt-24 pb-16 px-4">
        <div className="container max-w-3xl mx-auto text-center">
          <span className="reveal reveal-delay-1 inline-flex items-center gap-2 px-3 py-1 rounded-full border border-white/10 bg-black/30 text-xs font-bold text-accent uppercase tracking-wider">
            <FileText size={14} /> Documentation
          </span>
          <h1 className="reveal reveal-delay-2 text-4xl md:text-5xl font-bold text-text leading-tight mt-4 mb-6">
            GateLoom docs
          </h1>
          <p className="reveal reveal-delay-3 text-lg text-muted leading-relaxed max-w-xl mx-auto">
            Engineering standards, API reference, installation, and the honest
            comparison — all version-controlled with the project.
          </p>
        </div>
      </section>

      <section className="section" id="docs-grid">
        <div className="container">
          <div className="grid grid-2 lg:grid-4 gap-6">
            {sections.map((section, si) => (
              <div key={section.title} ref={observe(si + 1)} className="reveal card p-6 hover:border-accent/50">
                <div className="flex items-center gap-3 mb-4">{section.icon}</div>
                <h3 className="font-bold text-text mb-2">{section.title}</h3>
                <p className="text-sm text-muted mb-4 leading-relaxed">{section.desc}</p>
                <ul className="space-y-2">
                  {section.items.map((item) => (
                    <li key={item.title} className="flex items-start gap-2">
                      <span className="mt-1 flex-shrink-0 text-xs text-faint">•</span>
                      {item.external ? (
                        <a
                          href={item.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`text-sm ${'text-accent hover:underline'}`}
                        >
                          {item.title}
                        </a>
                      ) : (
                        <Link
                          to={item.href}
                          className={`text-sm ${'text-muted hover:text-text transition-colors'}`}
                        >
                          {item.title}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section bg-black/20" id="quick-reference">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Quick reference</span>
            <h2>First scan in 60 seconds</h2>
            <p>No signup, no API key, zero setup.</p>
          </div>

          <div className="grid grid-2 gap-8">
            <div className="reveal reveal-delay-1">
              <div className="p-4 rounded-lg border border-white/10 bg-black/30 mb-4 font-mono text-sm text-text">
                cd server<br />
                npm install<br />
                npm run gate -- --help
              </div>
              <h4 className="font-bold text-text mb-2">1. Install</h4>
              <p className="text-sm text-muted mb-4">Clone the repo and install server dependencies.</p>
              <div className="p-4 rounded-lg border border-white/10 bg-black/30 mb-4 font-mono text-sm text-text">
                node dist/src/cli/index.js scan https://github.com/RavinLabs/GateLoom
              </div>
              <h4 className="font-bold text-text mb-2">2. Scan</h4>
              <p className="text-sm text-muted mb-4">Point it at any public GitHub repo.</p>
              <div className="p-4 rounded-lg border border-white/10 bg-black/30 font-mono text-sm text-text">
                node dist/src/cli/index.js tui
              </div>
              <h4 className="font-bold text-text mb-2">3. Explore</h4>
              <p className="text-sm text-muted">Open the interactive TUI.</p>
            </div>

            <div className="reveal reveal-delay-2 card p-6">
              <h4 className="font-bold text-text mb-3">Exit codes</h4>
              <ul className="space-y-2 text-sm text-muted mb-6">
                <li className="flex items-start gap-2"><span className="text-green-400 font-mono">0</span> ok — no critical/high findings</li>
                <li className="flex items-start gap-2"><span className="text-amber-400 font-mono">1</span> open critical/high findings or runtime error</li>
                <li className="flex items-start gap-2"><span className="text-red-400 font-mono">2</span> usage error</li>
              </ul>
              <h4 className="font-bold text-text mb-3">Key flags</h4>
              <ul className="space-y-2 text-sm text-muted font-mono">
                <li><span className="text-accent">--json</span> — scriptable output</li>
                <li><span className="text-accent">--tui</span> — full-screen terminal UI</li>
                <li><span className="text-accent">--server &lt;url&gt;</span> — connect to a running server</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="source">
        <div className="container max-w-2xl mx-auto text-center">
          <div className="reveal card p-10 md:p-16 text-center">
            <h2 className="text-3xl font-bold text-text mb-4">Read the source of truth</h2>
            <p className="text-muted mb-8 leading-relaxed">
              Every standard, rule ID, and engineering decision lives in the
              repository docs. The code is the documentation.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <a href="https://github.com/RavinLabs/GateLoom" target="_blank" rel="noopener noreferrer" className="btn btn-primary px-8 py-3">
                View on GitHub <ArrowRight size={18} />
              </a>
              <Link to="/architecture" className="btn btn-ghost px-8 py-3">
                System architecture
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
