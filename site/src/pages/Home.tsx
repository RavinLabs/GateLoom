import { ArrowRight, Check, Code2, FileSearch2, GitBranch, Layers3, ShieldCheck, TerminalSquare } from 'lucide-react';
import { Link } from 'react-router-dom';
import { FeedbackForm } from '../components/FeedbackForm';
import { Hero } from '../components/Hero';
import { repoUrl } from '../lib/github';

const capabilities = [
  { icon: GitBranch, title: 'Connect evidence across files', body: 'Join workflow permissions, triggers and build arguments to the Dockerfile and Compose settings that consume them.' },
  { icon: FileSearch2, title: 'Point to exact config locations', body: 'Span-aware parsers attach file and line evidence to findings so a developer can inspect the reason.' },
  { icon: ShieldCheck, title: 'Check the proposed change again', body: 'Re-parse and re-scan patches in memory. Report whether the target rule cleared and whether new configured rules appeared.' },
  { icon: Layers3, title: 'Leave an inspectable trail', body: 'View risk chains, a unified diff and a SHA-256 hash-chained audit receipt for the scan.' },
];

const surfaces = [
  { icon: TerminalSquare, title: 'CLI + terminal UI', body: 'Scan a local path or GitHub repo, inspect history, export diffs, and use the interactive terminal.' },
  { icon: Code2, title: 'Web dashboard', body: 'Review scans, findings, blast-radius graphs, patches, audit history, and workspace context.' },
  { icon: Layers3, title: 'Desktop + MCP', body: 'Run the same pipeline in the Electron shell or expose scan tools to an MCP client.' },
];

export function Home() {
  return (
    <>
      <Hero />

      <section id="why" className="section">
        <div className="container">
          <div className="section-header">
            <span className="kicker">The gap GateLoom checks</span>
            <h2>A risk can begin in CI and end inside an image.</h2>
            <p>A workflow scanner and a Dockerfile linter each see useful evidence. GateLoom adds the relationship between those files.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {capabilities.map(({ icon: Icon, title, body }, index) => (
              <article className={`reveal card h-full border-white/[.08] p-6 ${index > 0 ? `reveal-delay-${Math.min(index, 3)}` : ''}`} key={title}>
                <span className="mb-5 flex h-10 w-10 items-center justify-center rounded-xl border border-accent/20 bg-accent/10 text-accent"><Icon size={19} /></span>
                <h3 className="mb-2 text-base font-semibold">{title}</h3>
                <p className="text-sm leading-6 text-muted">{body}</p>
              </article>
            ))}
          </div>
          <div className="mt-6 rounded-xl border border-white/[.08] bg-white/[.025] px-5 py-4 text-sm leading-6 text-muted">
            <strong className="text-text">Designed for the hand-off:</strong> CI definitions, image build instructions and runtime service configuration can disagree even when each file looks reasonable alone.
          </div>
        </div>
      </section>

      <section id="workflow" className="section border-y border-white/[.06] bg-[#0c0d0f]">
        <div className="container">
          <div className="section-header">
            <span className="kicker">How a scan works</span>
            <h2>Follow the evidence from input to receipt.</h2>
            <p>The agent coordinates the work. Deterministic parsing and rules decide whether a finding exists.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {[
              ['01', 'Collect', 'Read configuration from a GitHub repository, an explicitly enabled local workspace, or pasted files.'],
              ['02', 'Parse', 'Read workflow YAML, Dockerfiles and Compose files without executing repository code.'],
              ['03', 'Correlate', 'Build cross-file chains such as secret build arguments, broad CI permissions and unsafe container settings.'],
              ['04', 'Verify + record', 'Re-parse and re-scan candidate patches, build the blast-radius graph, then seal the scan trail.'],
            ].map(([number, title, body], index) => (
              <article key={number} className={`reveal card border-white/[.08] bg-[#111215] p-6 ${index ? `reveal-delay-${Math.min(index, 3)}` : ''}`}>
                <span className="font-mono text-xs text-accent">STEP {number}</span>
                <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted">{body}</p>
              </article>
            ))}
          </div>
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-300/15 bg-amber-300/[.04] p-4 text-sm leading-6 text-muted">
            <ShieldCheck className="mt-0.5 shrink-0 text-amber-300" size={17} />
            <p><strong className="text-text">Verification has a precise scope.</strong> It checks syntax, whether the targeted configured rule cleared, and whether new configured rules appeared. It does not prove that the application runs correctly or that a system is fully secure.</p>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container grid items-center gap-12 lg:grid-cols-[.9fr_1.1fr]">
          <div>
            <span className="kicker">One engine, several ways to use it</span>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Use GateLoom where the work happens.</h2>
            <p className="mt-4 max-w-lg leading-7 text-muted">A solo developer can run it from a terminal. A team can host the web app and use repository access. An AI client can call the MCP tools. The scan engine stays the same.</p>
            <Link to="/features" className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-accent hover:underline">Explore every surface <ArrowRight size={15} /></Link>
          </div>
          <div className="grid gap-3">
            {surfaces.map(({ icon: Icon, title, body }) => (
              <div key={title} className="reveal flex gap-4 rounded-xl border border-white/[.08] bg-white/[.025] p-5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[.04] text-accent"><Icon size={18} /></span>
                <div><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm leading-6 text-muted">{body}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <ComparisonSection />

      <section className="section bg-[#0c0d0f]">
        <div className="container grid gap-4 md:grid-cols-2">
          <div className="reveal card border-white/10 p-7 sm:p-9">
            <span className="kicker">Open source</span>
            <h2 className="mt-3 text-2xl font-semibold">Inspect the rules. Run the tests. Make it yours.</h2>
            <p className="mt-3 text-sm leading-6 text-muted">GateLoom is published under the MIT license. The server, web app, desktop wrapper, CLI and MCP tools are in the repository.</p>
            <div className="mt-6 flex flex-wrap gap-3"><a className="btn btn-outline" href={repoUrl} target="_blank" rel="noopener noreferrer">Source on GitHub <ArrowRight size={15} /></a><Link className="btn btn-ghost" to="/about">About RavinLabs</Link></div>
          </div>
          <div className="reveal card border-white/10 p-7 sm:p-9">
            <span className="kicker">Built for practical review</span>
            <h2 className="mt-3 text-2xl font-semibold">A useful answer should be easy to challenge.</h2>
            <p className="mt-3 text-sm leading-6 text-muted">Every result should point to the files and rules behind it. If the check needs an external digest or a runtime judgment, GateLoom marks it for manual review.</p>
            <div className="mt-5 flex items-center gap-2 text-sm text-green-300"><Check size={16} /> No invented external SHAs or image digests</div>
            <Link className="mt-5 inline-flex items-center gap-2 text-sm text-accent hover:underline" to="/architecture">Read the design and limits <ArrowRight size={15} /></Link>
          </div>
        </div>
      </section>

      <FeedbackForm />

      <section className="pb-20 pt-4">
        <div className="container">
          <div className="reveal rounded-2xl border border-accent/15 bg-gradient-to-br from-accent/[.08] to-transparent p-7 sm:p-10">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div><p className="font-mono text-xs uppercase tracking-[.15em] text-accent">Ready to inspect a repo?</p><h2 className="mt-2 text-2xl font-semibold">Start with the CLI or read the system design.</h2></div>
              <div className="flex flex-wrap gap-3"><Link className="btn btn-primary" to="/download">Get GateLoom <ArrowRight size={15} /></Link><Link className="btn btn-ghost" to="/docs">Read the docs</Link></div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function ComparisonSection() {
  const rows = [
    ['Scan one file at a time', 'A common design', 'Scans related workflow, Dockerfile and Compose inputs together'],
    ['Join configuration across files', 'Varies by tool', 'Models configured cross-file risk chains (CF-001–CF-003)'],
    ['Re-check candidate patches', 'Tool-dependent', 'Re-parse and re-scan against configured rules'],
    ['Use existing scanners', 'Core workflow', 'Complements them; does not replace CVE or runtime monitoring'],
  ];
  return (
    <section id="comparison" className="section border-y border-white/[.06]">
      <div className="container">
        <div className="section-header">
          <span className="kicker">Where GateLoom fits</span>
          <h2>Connect existing checks instead of replacing them.</h2>
          <p>Use a focused tool for each job, then add a view of how CI and container configuration affect one another.</p>
        </div>
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full min-w-[690px] border-collapse text-left text-sm">
            <thead className="bg-white/[.035]"><tr><th className="p-4 font-medium text-faint">Capability</th><th className="p-4 font-medium text-faint">Typical single-file check</th><th className="p-4 font-medium text-accent">GateLoom</th></tr></thead>
            <tbody>{rows.map((row) => <tr key={row[0]} className="border-t border-white/[.07]"><th scope="row" className="p-4 font-medium text-text">{row[0]}</th><td className="p-4 text-muted">{row[1]}</td><td className="p-4 text-muted">{row[2]}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="mt-4 text-xs leading-6 text-faint">This describes GateLoom’s scope, not a feature-by-feature audit of every security product. It does not scan built images for CVEs or monitor running workloads. <a className="text-accent hover:underline" href={`${repoUrl}/blob/main/docs/COMPARISON.md`} target="_blank" rel="noopener noreferrer">Read the detailed comparison</a>.</p>
      </div>
    </section>
  );
}
