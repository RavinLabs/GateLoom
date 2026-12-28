import { useState } from 'react';
import { ArrowRight, ArrowUpRight, BookOpen, Braces, Code2, Download, Terminal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { repoUrl } from '../lib/github';

const references = [
  { title: 'System architecture', description: 'Pipeline, agent roles, rule families, API and security boundaries.', path: 'docs/ARCHITECTURE.md', icon: Braces },
  { title: 'Detailed comparison', description: 'Scope and known limits alongside existing security tools.', path: 'docs/COMPARISON.md', icon: Code2 },
  { title: 'Rule catalog', description: 'Workflow, Dockerfile and Compose checks with rule IDs.', path: 'server/src/scanner/README.md', icon: BookOpen },
  { title: 'CLI and terminal UI', description: 'Commands, flags, modes, output and exit codes.', path: 'server/src/cli/README.md', icon: Terminal },
  { title: 'MCP server', description: 'Available scan tools and client connection options.', path: 'server/src/mcp/README.md', icon: Braces },
  { title: 'Deployment', description: 'Build and run the server and web application.', path: 'site/docs/DEPLOYMENT.md', icon: Download },
  { title: 'Contributing', description: 'Repository workflow and development standards.', path: 'CONTRIBUTING.md', icon: Code2 },
  { title: 'Security policy', description: 'Security boundaries and responsible reporting.', path: 'SECURITY.md', icon: BookOpen },
];

export function DocsPage() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-white/[.06] py-20 sm:py-24">
        <div className="hero-glow pointer-events-none absolute inset-0 -z-10" />
        <div className="container max-w-4xl">
          <span className="kicker"><BookOpen size={14} /> Documentation</span>
          <h1 className="reveal mt-4 text-5xl font-semibold tracking-[-.045em] sm:text-6xl">From first scan to system internals.</h1>
          <p className="reveal reveal-delay-1 mt-5 max-w-2xl text-lg leading-8 text-muted">Start with the command line, then follow the source documents for architecture, rules, deployment and integrations.</p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Quick start · Node.js 22</span>
            <h2>Run a public repository scan.</h2>
            <p>The CLI compiles the TypeScript server and scans a repository without requiring an LLM key.</p>
          </div>
          <div className="mx-auto grid max-w-4xl gap-5 lg:grid-cols-[1.1fr_.9fr]">
            <div className="card border-white/10 bg-[#101114] p-5 sm:p-7">
              <div className="mb-4 flex items-center justify-between gap-3"><span className="font-mono text-xs text-faint">TERMINAL</span><CopyCommand /></div>
              <pre className="overflow-x-auto font-mono text-xs leading-7 text-muted"><code>{'git clone https://github.com/RavinLabs/GateLoom.git\ncd GateLoom/server\nnpm ci\nnpm run gate -- scan https://github.com/owner/repo'}</code></pre>
              <p className="mt-4 border-t border-white/[.07] pt-4 text-xs leading-6 text-faint">Replace <code className="text-accent">owner/repo</code> with the public repository you want to scan. For private repositories, use one of the documented GitHub access methods.</p>
            </div>
            <div className="card border-white/10 p-5 sm:p-7">
              <h3 className="text-lg font-semibold">What you get</h3>
              <ul className="mt-4 grid gap-3 text-sm text-muted">
                <li>Findings with file and line evidence</li>
                <li>Cross-file risk chains and blast-radius graph data</li>
                <li>Candidate patches and a unified diff</li>
                <li>Patch re-check result and audit receipt</li>
              </ul>
              <p className="mt-5 text-xs leading-6 text-faint">Patch verification checks configured rules and syntax; it does not prove runtime correctness.</p>
              <Link to="/architecture" className="mt-5 inline-flex items-center gap-2 text-sm text-accent hover:underline">See the pipeline <ArrowRight size={14} /></Link>
            </div>
          </div>
        </div>
      </section>

      <section className="section border-y border-white/[.06] bg-[#0c0d0f]">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Source-of-truth references</span>
            <h2>Read the implementation docs.</h2>
            <p>These links open the version-controlled project documents on GitHub.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {references.map(({ title, description, path, icon: Icon }) => (
              <a key={path} href={`${repoUrl}/blob/main/${path}`} target="_blank" rel="noopener noreferrer" className="reveal card group border-white/[.08] p-5 hover:border-accent/30">
                <div className="flex items-center justify-between"><span className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[.04] text-accent"><Icon size={17} /></span><ArrowUpRight size={15} className="text-faint transition group-hover:text-accent" /></div>
                <h3 className="mt-5 font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted">{description}</p>
              </a>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Integration map</span>
            <h2>Four entry points. One scan pipeline.</h2>
            <p>Use the interface that fits how the repository is managed.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {[
              ['CLI / TUI', 'Run scans, review history, export diffs and interact from a terminal.'],
              ['Web dashboard', 'Review scans, findings, graph, diff, audit, history and settings.'],
              ['Desktop', 'Electron shell around the web UI and local server.'],
              ['MCP', 'Expose scan and history tools to compatible AI clients.'],
            ].map(([title, body]) => <article key={title} className="reveal card border-white/10 p-5"><h3 className="font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-muted">{body}</p></article>)}
          </div>
          <div className="mt-8 flex flex-wrap justify-center gap-3"><Link className="btn btn-primary" to="/download">Downloads and install <Download size={15} /></Link><a className="btn btn-ghost" href={`${repoUrl}/blob/main/README.md`} target="_blank" rel="noopener noreferrer">Full README <ArrowUpRight size={15} /></a></div>
        </div>
      </section>
    </>
  );
}

function CopyCommand() {
  const [copied, setCopied] = useState(false);
  const command = 'git clone https://github.com/RavinLabs/GateLoom.git\ncd GateLoom/server\nnpm ci\nnpm run gate -- scan https://github.com/owner/repo';
  return (
    <button type="button" className="rounded border border-white/10 px-2.5 py-1 text-[11px] text-muted transition hover:border-accent/30 hover:text-accent" onClick={async () => {
      try {
        await navigator.clipboard.writeText(command);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      } catch {
        setCopied(false);
      }
    }}>
      {copied ? 'Copied' : 'Copy command'}
    </button>
  );
}
