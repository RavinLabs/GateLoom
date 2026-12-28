import { Link, useOutletContext } from 'react-router-dom';
import { Zap, ShieldCheck, Terminal, Layers, Code, Github, Play } from 'lucide-react';
import { Hero, DownloadSection } from '../components/Hero';
import { DonationForm } from '../components/DonationForm';

export function Home() {
  const ctx = useOutletContext<{ observe: (el: HTMLElement | null, id: string) => void }>();

  return (
    <div>
      <Hero />
      <DownloadSection />

      {/* About / why Gateloom */}
      <section className="section" id="about">
        <div className="container">
          <div className="grid grid-2 items-center gap-10">
            <div className="reveal reveal-delay-1 p-8 rounded-xl border border-white/10 bg-black/30">
              <h2 className="text-3xl font-bold text-text mb-4">Why GateLoom exists</h2>
              <p className="text-muted leading-relaxed mb-6">
                Modern pipelines split truth across independent configuration
                systems that never talk to each other: GitHub Actions
                workflows, Dockerfiles, and Compose files. Single-file linters
                see each piece in isolation and miss the compound risk that
                only appears when you join them.
              </p>
              <ul className="space-y-4 text-sm text-muted">
                <li className="flex items-center gap-3">
                  <Zap size={16} className="text-accent flex-shrink-0" />
                  <span><strong>Cross-file correlation</strong> — links workflow
                  permissions &amp; build-args to the Dockerfile that consumes them.</span>
                </li>
                <li className="flex items-center gap-3">
                  <ShieldCheck size={16} className="text-green-400 flex-shrink-0" />
                  <span><strong>Verified patches</strong> — every proposed fix is
                  re-parsed and re-scanned to prove zero regressions.</span>
                </li>
                <li className="flex items-center gap-3">
                  <Code size={16} className="text-amber-400 flex-shrink-0" />
                  <span><strong>SHA-256 audit receipts</strong> — hash-chained,
                  tamper-evident proof of every scan, patch, and verification.</span>
                </li>
              </ul>
              <div className="mt-8 flex items-center gap-3">
                <span className="text-xs font-bold uppercase tracking-wider text-faint">OSS · MIT</span>
                <a href="https://github.com/RavinLabs/GateLoom" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline text-sm font-medium">
                  View source on GitHub
                </a>
              </div>
            </div>

            <div className="reveal reveal-delay-2">
              <div className="aspect-video rounded-xl border border-white/10 bg-black/40 overflow-hidden relative group">
                <img
                  src="/architecture.svg"
                  alt="GateLoom cross-file risk graph"
                  className="w-full h-full object-cover opacity-60 group-hover:opacity-100 transition-opacity duration-500"
                  loading="lazy"
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-black/80 border border-white/10 backdrop-blur-sm">
                    <Play size={18} className="text-accent" />
                    <span className="text-sm font-medium text-text">Architecture diagram</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities grid */}
      <section className="section bg-black/20" id="capabilities">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Capabilities</span>
            <h2>One engine, every surface</h2>
            <p>The same deterministic pipeline runs wherever you need it.</p>
          </div>

          <div className="grid grid-3">
            {[...capabilities].map((cap, i) => (
              <div
                key={cap.id}
                ref={(el) => ctx && ctx.observe(el, `cap-${i}`)}
                className={`reveal card p-6 hover:border-accent/50`}
              >
                <div className="w-10 h-10 rounded-lg flex items-center justify-center mb-5 {cap.color}">
                  {cap.icon}
                </div>
                <h3 className="text-lg font-bold text-text mb-2">{cap.title}</h3>
                <p className="text-sm text-muted leading-relaxed">{cap.desc}</p>
                <Link to="/features" className="mt-4 inline-block text-sm font-medium text-accent hover:underline">
                  Learn more →
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Comparison */}
      <section className="section" id="comparison">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Honest comparison</span>
            <h2>Why GateLoom with GitHub CI</h2>
            <p>
              `gh` and GitHub Actions manage your pipelines. GateLoom verifies
              them — across files, with proof.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-white/10">
                  <th className="pb-4 text-left text-faint font-semibold uppercase tracking-wider">Capability</th>
                  <th className="pb-4 text-center text-faint font-semibold uppercase tracking-wider">gh CLI</th>
                  <th className="pb-4 text-center text-faint font-semibold uppercase tracking-wider">GitHub Actions</th>
                  <th className="pb-4 text-center text-faint font-semibold uppercase tracking-wider">GateLoom</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {[...comparisonRows].map((row) => (
                  <tr key={row.cap} className="reveal">
                    <td className="py-5 text-text font-medium">{row.cap}</td>
                    <td className="py-5 text-center">{row.gh ? <span className="text-green-400">✓</span> : <span className="text-faint">—</span>}</td>
                    <td className="py-5 text-center">{row.actions ? <span className="text-green-400">✓</span> : <span className="text-faint">—</span>}</td>
                    <td className="py-5 text-center"><span className="text-accent font-bold">✓</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-6 text-xs text-faint max-w-xl mx-auto">
            Full methodology: GateLoom parses `.github/workflows/*.yml`,
            `Dockerfile`, and `docker-compose*.yml` together with exact AST line
            citations — something no single-file scanner does.
          </p>
        </div>
      </section>

      {/* Donation */}
      <DonationForm className="section mb-0" />

    </div>
  );
}

const capabilities = [
  {
    id: 'cli',
    title: 'Gateloom CLI',
    desc: 'Scan any path or GitHub URL from the terminal. `--json` for scripting, `--tui` for the full-screen chat interface.',
    icon: <Terminal size={20} />,
    color: 'bg-white/5 border-white/10 text-accent',
  },
  {
    id: 'tui',
    title: 'Gateloom TUI',
    desc: 'Interactive terminal UI with mouse support, live model discovery, 31 providers, and workspace sessions.',
    icon: <Layers size={20} />,
    color: 'bg-white/5 border-white/10 text-green-400',
  },
  {
    id: 'desktop',
    title: 'Gateloom Desktop',
    desc: 'Electron shell bundling the server + web UI, with system tray and unsigned cross-OS installers.',
    icon: <Code size={20} />,
    color: 'bg-white/5 border-white/10 text-amber-400',
  },
  {
    id: 'web',
    title: 'Web dashboard',
    desc: 'React + React Flow dashboard: Overview, Composer, Findings, Blast-Radius Graph, Diff, Audit.',
    icon: <Github size={20} />,
    color: 'bg-white/5 border-white/10 text-text',
  },
  {
    id: 'mcp',
    title: 'MCP server',
    desc: 'Expose scan tools to AI clients over stdio or Streamable HTTP.',
    icon: <ShieldCheck size={20} />,
    color: 'bg-white/5 border-white/10 text-green-400',
  },
  {
    id: 'graph',
    title: 'Blast-radius graph',
    desc: 'Interactive cross-file risk chain visualization with blast-radius impact.',
    icon: <Zap size={20} />,
    color: 'bg-white/5 border-white/10 text-amber-400',
  },
];

const comparisonRows = [
  { cap: 'Parse workflows + Dockerfile + Compose together', gh: false, actions: false },
  { cap: 'Exact AST line citations (never guessed offsets)', gh: false, actions: false },
  { cap: 'Cross-file risk chains (CF-001 – CF-003)', gh: false, actions: false },
  { cap: 'Re-parse & re-scan patches to prove 0 regressions', gh: false, actions: false },
  { cap: 'Honest manual_review for external SHAs/digests', gh: false, actions: false },
  { cap: 'SHA-256 hash-chained audit receipt', gh: false, actions: false },
  { cap: 'Unified git diff output', gh: false, actions: false },
  { cap: 'Blast-radius graph visualization', gh: false, actions: false },
  { cap: 'CLI + TUI + Desktop + MCP', gh: true, actions: false },
];
