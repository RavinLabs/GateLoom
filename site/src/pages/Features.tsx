import { Link, useOutletContext } from 'react-router-dom';
import { Zap, ShieldCheck, Terminal, Layers, Code, Github, Play, Lock, FileText, BarChart3, Bug, RefreshCw } from 'lucide-react';

interface LayoutContext {
  observe: (el: HTMLElement | null, id: string) => void;
  revealed: Set<string>;
  setRevealed: (v: Set<string>) => void;
}

const observe = (delay: number) => (el: HTMLElement | null) => {
  const ctx = useOutletContext<LayoutContext>();
  if (ctx) ctx.observe(el, `feat-${delay}`);
};

export function FeaturesPage() {
  return (
    <div className="space-y-16">
      <section className="pt-24 pb-16 px-4">
        <div className="container max-w-3xl mx-auto text-center">
          <span className="reveal reveal-delay-1 inline-flex items-center gap-2 px-3 py-1 rounded-full border border-white/10 bg-black/30 text-xs font-bold text-accent uppercase tracking-wider">
            <Zap size={14} /> Capabilities
          </span>
          <h1 className="reveal reveal-delay-2 text-4xl md:text-5xl font-bold text-text leading-tight mt-4 mb-6">
            Everything GateLoom <br />
            can verify
          </h1>
          <p className="reveal reveal-delay-3 text-lg text-muted leading-relaxed max-w-xl mx-auto">
            Cross-file CI/CD ↔ container correlation, verified patches, and
            tamper-evident audit — across CLI, TUI, desktop, web, and MCP.
          </p>
        </div>
      </section>

      {/* Feature grid */}
      <section className="section" id="features">
        <div className="container">
          <div className="grid grid-3 gap-6">
            {[
              {
                title: 'Cross-file risk correlation',
                icon: <Layers size={20} className="text-accent" />,
                desc: 'Joins GitHub Actions workflows, Dockerfile, and Compose into one graph — finding compound risks single-file scanners miss (CF-001 – CF-003).',
                badge: 'CF-001–003',
              },
              {
                title: 'Exact AST line citations',
                icon: <FileText size={20} className="text-cyan-400" />,
                desc: 'Span-aware YAML parsing gives real line numbers, never guessed offsets, for every finding.',
                badge: 'Deterministic',
              },
              {
                title: 'Verified patch loop',
                icon: <RefreshCw size={20} className="text-green-400" />,
                desc: 'Every proposed patch is re-parsed and re-scanned in memory to prove zero new regressions before delivery.',
                badge: 'Re-verified',
              },
              {
                title: 'SHA-256 audit receipts',
                icon: <Lock size={20} className="text-amber-400" />,
                desc: 'Hash-chained, tamper-evident proof of every scan, patch attempt, and verification — downloadable as JSON.',
                badge: 'Audited',
              },
              {
                title: 'Honest manual_review',
                icon: <Bug size={20} className="text-faint" />,
                desc: 'External SHAs/digests that cannot be verified are honestly flagged manual_review — never fabricated.',
                badge: 'Honest',
              },
              {
                title: 'Blast-radius graph',
                icon: <BarChart3 size={20} className="text-accent" />,
                desc: 'Interactive visualization of cross-file risk chains and blast-radius impact across your pipeline.',
                badge: 'Visual',
              },
            ].map((f, i) => (
              <div key={f.title} ref={observe(i + 1)} className="reveal card p-6 hover:border-accent/50">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center mb-5 bg-white/5 border border-white/10">
                  {f.icon}
                </div>
                <span className="inline-block mb-3 badge badge-accent">{f.badge}</span>
                <h3 className="font-bold text-text mb-2">{f.title}</h3>
                <p className="text-sm text-muted leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Surfaces */}
      <section className="section bg-black/20" id="surfaces">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Surfaces</span>
            <h2>CLI · TUI · Desktop · Web · MCP</h2>
            <p>One engine, every interface. Install what fits your workflow.</p>
          </div>

          <div className="grid grid-3 gap-6">
            {[
              {
                title: 'Gateloom CLI',
                icon: <Terminal size={20} className="text-accent" />,
                desc: 'Scan any path or GitHub URL from the terminal. `--json` for scripting, `--tui` for the interactive UI. Exit codes 0/1/2.',
                install: 'node dist/src/cli/index.js scan <path|url>',
              },
              {
                title: 'Gateloom TUI',
                icon: <Play size={20} className="text-green-400" />,
                desc: 'Full-screen terminal chat with mouse support, live model discovery, 31 providers, workspace sessions, and settings overlay.',
                install: 'node dist/src/cli/index.js tui',
              },
              {
                title: 'Gateloom Desktop',
                icon: <Code size={20} className="text-amber-400" />,
                desc: 'Electron shell bundling the server + web UI, with system tray. AppImage · .dmg · .exe installers.',
                install: 'GitHub Releases',
              },
              {
                title: 'Web dashboard',
                icon: <Github size={20} className="text-text" />,
                desc: 'React + React Flow dashboard: Overview, Composer, Findings, Blast-Radius Graph, Diff, Audit, History, Settings.',
                install: 'Electron / self-host',
              },
              {
                title: 'MCP server',
                icon: <ShieldCheck size={20} className="text-green-400" />,
                desc: 'Expose scan tools to AI clients over stdio or Streamable HTTP with optional bearer auth.',
                install: 'npm run mcp',
              },
            ].map((surf, i) => (
              <div key={surf.title} ref={observe(i + 10)} className="reveal card p-6 hover:border-accent/50">
                <div className="flex items-center gap-3 mb-4">{surf.icon}</div>
                <h3 className="font-bold text-text mb-2">{surf.title}</h3>
                <p className="text-sm text-muted leading-relaxed mb-4">{surf.desc}</p>
                <div className="mt-4 p-3 rounded bg-black/30 border border-white/5 font-mono text-xs text-faint break-all">
                  {surf.install}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Honest comparison table */}
      <section className="section" id="comparison">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Honest comparison</span>
            <h2>Why GateLoom with GitHub CI</h2>
            <p>`gh` and GitHub Actions manage pipelines. GateLoom verifies them — across files, with proof.</p>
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
                {[
                  ['Parse workflows + Dockerfile + Compose together', false, false, true],
                  ['Exact AST line citations', false, false, true],
                  ['Cross-file risk chains (CF-001–003)', false, false, true],
                  ['Re-parse & re-scan patches (0 regressions)', false, false, true],
                  ['Honest manual_review for external SHAs', false, false, true],
                  ['SHA-256 hash-chained audit receipt', false, false, true],
                  ['Unified git diff output', false, false, true],
                  ['Blast-radius graph visualization', false, false, true],
                  ['CLI + TUI + Desktop + MCP', true, false, true],
                ].map((row, i) => (
                  <tr key={i} className="reveal">
                    <td className="py-5 text-text font-medium">{row[0]}</td>
                    <td className="py-5 text-center">{row[1] ? <span className="text-green-400">✓</span> : <span className="text-faint">—</span>}</td>
                    <td className="py-5 text-center">{row[2] ? <span className="text-green-400">✓</span> : <span className="text-faint">—</span>}</td>
                    <td className="py-5 text-center"><span className="text-accent font-bold">✓</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="section" id="get-started">
        <div className="container max-w-2xl mx-auto text-center">
          <div className="reveal card p-10 md:p-16 text-center">
            <h2 className="text-3xl font-bold text-text mb-4">Start verifying in one command</h2>
            <p className="text-muted mb-8 leading-relaxed">
              Clone, build, and scan any repo. No Docker required — or grab the
              desktop app from GitHub Releases.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link to="/download" className="btn btn-primary px-8 py-3">
                Download Gateloom
              </Link>
              <a href="https://github.com/RavinLabs/GateLoom" target="_blank" rel="noopener noreferrer" className="btn btn-ghost px-8 py-3">
                View source on GitHub
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
