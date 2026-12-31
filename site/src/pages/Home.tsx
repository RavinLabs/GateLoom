import {
  ArrowRight,
  Check,
  Code2,
  FileSearch2,
  GitBranch,
  Layers3,
  ShieldCheck,
  TerminalSquare,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ComparisonSection } from '../components/ComparisonSection';
import { CrossFileRadar } from '../components/CrossFileRadar';
import { DeploymentModesSection } from '../components/DeploymentModesSection';
import { FeedbackForm } from '../components/FeedbackForm';
import { Hero } from '../components/Hero';
import { InteractiveProductDemo } from '../components/InteractiveProductDemo';
import { McpShowcaseSection } from '../components/McpShowcaseSection';
import { SubagentSwarmSection } from '../components/SubagentSwarmSection';
import { repoUrl } from '../lib/github';

const capabilities = [
  {
    icon: GitBranch,
    title: 'Connect evidence across files',
    body: 'Join CI/CD pipelines, containers, Kubernetes, Terraform/IaC, serverless, packages, secrets hygiene, and governance files together (CF-001–CF-008).',
  },
  {
    icon: FileSearch2,
    title: 'Full-tree scan & OSV.dev CVEs',
    body: 'Adaptive discovery reads up to 60 prioritized files across 8 categories (8× parallel, 2 MB lockfiles) and audits 6 lockfile ecosystems via paginated OSV.dev.',
  },
  {
    icon: TerminalSquare,
    title: 'AST taint SAST, image & runtime',
    body: 'Go beyond regex configs with TypeScript Compiler AST taint SAST, Trivy-backed container image CVE scans, SSRF-safe runtime/CSPM probes, and SARIF 2.1.0 export.',
  },
  {
    icon: ShieldCheck,
    title: 'Verified patches & direct PRs',
    body: 'Re-parse and re-scan candidate patches in memory, then open gateloom/fix-* or CVE version-bump PRs straight from Verified Patch Diff or Composer.',
  },
  {
    icon: ShieldCheck,
    title: 'Hardened auth & live SSE',
    body: 'GitHub App OAuth caches your repo list in SQLite, while __Host- cookies, sliding 90d renewal, Active Devices revoke, Electron safeStorage, and split MCP logout keep every session safe.',
  },
  {
    icon: Layers3,
    title: 'Leave an inspectable trail',
    body: 'Review Blast-Radius Graphs, PR-style unified/split diffs, SHA-256 hash-chained receipts, and live agentId/parentAgentId subagent trees in Trajectory & Trace.',
  },
];

const steps = [
  ['01', 'Collect', 'Read up to 60 prioritized files across 8 categories (plus 6 lockfiles, routes, and security code) from GitHub, a local workspace, or pasted input.'],
  ['02', 'Parse & audit', 'Run AST/YAML/JSON parsers, deterministic rules, TypeScript taint SAST, app-security code checks, and live OSV.dev CVE lookups in memory.'],
  ['03', 'Correlate', 'Connect evidence into cross-file risk chains (CF-001–CF-008) across CI/CD, containers, Kubernetes, IaC, serverless, and supply chain.'],
  ['04', 'Verify + record', 'Re-parse and re-scan candidate patches, build the blast-radius graph, export git diff / SARIF 2.1.0, and seal the SHA-256 receipt.'],
];

const surfaces = [
  {
    icon: TerminalSquare,
    title: 'CLI + terminal UI',
    body: 'Scan a local path or GitHub repo, inspect history, export diffs, and work in the interactive terminal.',
  },
  {
    icon: Code2,
    title: 'Web dashboard',
    body: 'Review scans, findings, blast-radius graphs, 54-tool Composer with up to 6 parallel subagents, animated Thinking banner, and live Trajectory & Trace.',
  },
  {
    icon: Layers3,
    title: 'Desktop + MCP (26 tools)',
    body: 'Run the same pipeline in Electron or connect any MCP client via per-user gl_mcp_… tokens with strict tenant isolation.',
  },
];

export function Home() {
  return (
    <>
      <Hero />

      <InteractiveProductDemo />

      <SubagentSwarmSection />

      <section id="why" className="section-band">
        <div className="container-site">
          <div className="section-header">
            <span className="kicker">The gap GateLoom checks</span>
            <h2>A risk can begin in CI and end inside an image.</h2>
            <p>
              Single-file linters inspect CI, containers, Kubernetes, or Terraform in isolation. GateLoom adds the relationship across all 8 categories.
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {capabilities.map(({ icon: Icon, title, body }, index) => (
              <article
                key={title}
                className={`reveal card flex h-full flex-col ${index > 0 ? `reveal-delay-${Math.min(index, 3)}` : ''}`}
              >
                <span className="mb-5 grid h-10 w-10 place-items-center rounded-xl border border-accent/20 bg-accent/10 text-accent">
                  <Icon size={19} />
                </span>
                <h3 className="text-base font-semibold text-text">{title}</h3>
                <p className="mt-2.5 text-sm leading-6 text-muted">{body}</p>
              </article>
            ))}
          </div>
          <div className="glass-surface mt-6 rounded-2xl px-5 py-4 text-sm leading-6 text-muted">
            <strong className="font-semibold text-text">Designed for the hand-off:</strong>{' '}
            CI definitions, image build instructions and runtime service configuration can disagree even when each file looks reasonable alone.
          </div>
        </div>
      </section>

      <CrossFileRadar />

      <section id="workflow" className="section-band section-muted">
        <div className="container-site">
          <div className="section-header">
            <span className="kicker">How a scan works</span>
            <h2>Follow the evidence from input to receipt.</h2>
            <p>
              The agent coordinates the work. Deterministic parsing and rules decide whether a finding exists.
            </p>
          </div>
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
            {steps.map(([number, title, body], index) => (
              <article
                key={number}
                className={`reveal card flex h-full flex-col ${index ? `reveal-delay-${Math.min(index, 3)}` : ''}`}
              >
                <span className="font-mono text-[11px] font-semibold tracking-[0.12em] text-accent">
                  STEP {number}
                </span>
                <h3 className="mt-4 text-lg font-semibold text-text">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted">{body}</p>
              </article>
            ))}
          </div>
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber/20 bg-amber/[0.05] px-5 py-4 text-sm leading-6 text-muted">
            <ShieldCheck className="mt-0.5 shrink-0 text-amber" size={18} />
            <p>
              <strong className="font-semibold text-text">Verification has a precise scope.</strong>{' '}
              It checks syntax, whether the targeted configured rule cleared, and whether new configured rules appeared. It does not prove that the application runs correctly or that a system is fully secure.
            </p>
          </div>
        </div>
      </section>

      <McpShowcaseSection />

      <section className="section-band">
        <div className="container-site grid items-center gap-12 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <span className="kicker">One engine, several ways to use it</span>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-text sm:text-4xl">
              Use GateLoom where the work happens.
            </h2>
            <p className="mt-4 max-w-lg text-base leading-7 text-muted">
              A solo developer can run it from a terminal. A team can host the web app and use repository access. An AI client can call the MCP tools. The scan engine stays the same.
            </p>
            <Link
              to="/features"
              className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-accent transition hover:text-accent-strong"
            >
              Explore every surface <ArrowRight size={15} />
            </Link>
          </div>
          <div className="grid gap-4">
            {surfaces.map(({ icon: Icon, title, body }, index) => (
              <div
                key={title}
                className={`reveal surface-panel flex items-start gap-4 p-5 transition hover:border-white/[0.15] ${
                  index ? `reveal-delay-${index}` : ''
                }`}
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-accent/20 bg-accent/10 text-accent">
                  <Icon size={18} />
                </span>
                <div>
                  <h3 className="text-base font-semibold text-text">{title}</h3>
                  <p className="mt-1 text-sm leading-6 text-muted">{body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <ComparisonSection />

      <DeploymentModesSection />

      <section className="section-band">
        <div className="container-site grid gap-5 md:grid-cols-2">
          <div className="reveal card p-7 sm:p-9">
            <span className="kicker">Open source</span>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-text">
              Inspect the rules. Run the tests. Make it yours.
            </h2>
            <p className="mt-3 text-sm leading-7 text-muted">
              GateLoom is published under the Apache-2.0 license. The server, web app, desktop wrapper, CLI and MCP tools are in the repository.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a className="btn btn-outline" href={repoUrl} target="_blank" rel="noopener noreferrer">
                Source on GitHub <ArrowRight size={15} />
              </a>
              <Link className="btn btn-ghost" to="/about">About RavinLabs</Link>
            </div>
          </div>

          <div className="reveal reveal-delay-1 card p-7 sm:p-9">
            <span className="kicker">Built for practical review</span>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-text">
              A useful answer should be easy to challenge.
            </h2>
            <p className="mt-3 text-sm leading-7 text-muted">
              Every result points to the files and rules behind it. If a check needs an external digest or a runtime judgment, GateLoom marks it for manual review.
            </p>
            <div className="mt-5 flex items-center gap-2 text-sm font-medium text-green">
              <Check size={16} /> No invented external SHAs or image digests
            </div>
            <div className="mt-5 flex flex-wrap gap-5">
              <Link
                className="inline-flex items-center gap-2 text-sm font-semibold text-accent transition hover:text-accent-strong"
                to="/architecture"
              >
                Read the design and limits <ArrowRight size={15} />
              </Link>
              <Link
                className="inline-flex items-center gap-2 text-sm font-semibold text-green transition hover:opacity-85"
                to="/architecture#benchmarks"
              >
                See real benchmarks <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section id="get-started" className="section-band section-muted">
        <div className="container-site">
          <div className="section-header">
            <span className="kicker">Install &amp; run in 60 seconds</span>
            <h2>Start on the web, desktop, or terminal.</h2>
            <p>
              Use the hosted app immediately with GitHub OAuth, download a native installer for your OS, or run the CLI/TUI from GitHub.
            </p>
          </div>
          <div className="grid gap-5 lg:grid-cols-3">
            <article className="reveal card flex flex-col p-6 sm:p-7">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
                1 · Web App (Zero Install)
              </span>
              <h3 className="mt-3 text-lg font-semibold text-text">Sign in &amp; scan any repo</h3>
              <ol className="mt-3 space-y-2 text-sm leading-6 text-muted">
                <li>1. Open <strong className="text-text">gateloom.averqel.com/app</strong>.</li>
                <li>2. Sign in with <strong className="text-text">GitHub OAuth</strong>.</li>
                <li>3. Connect repos via <code className="text-xs text-accent">gateloom-security</code> and launch a scan or Composer.</li>
              </ol>
              <a
                className="btn btn-primary mt-6 w-full justify-center"
                href="https://gateloom.averqel.com/app"
              >
                Open Web App <ArrowRight size={15} />
              </a>
            </article>

            <article className="reveal reveal-delay-1 card flex flex-col p-6 sm:p-7">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-green">
                2 · Desktop App
              </span>
              <h3 className="mt-3 text-lg font-semibold text-text">Native installers for every OS</h3>
              <ul className="mt-3 space-y-2 text-sm leading-6 text-muted">
                <li><strong className="text-text">Linux:</strong> <code>.deb</code>, <code>.rpm</code>, <code>.AppImage</code> (x64 &amp; ARM64)</li>
                <li><strong className="text-text">Windows:</strong> <code>.exe</code> NSIS installer (x64 &amp; ARM64)</li>
                <li><strong className="text-text">macOS:</strong> <code>.dmg</code> &amp; <code>.zip</code> (Apple Silicon &amp; Intel)</li>
              </ul>
              <Link className="btn btn-outline mt-6 w-full justify-center" to="/download">
                Download for your PC <ArrowRight size={15} />
              </Link>
            </article>

            <article className="reveal reveal-delay-2 card flex flex-col p-6 sm:p-7">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-amber">
                3 · CLI &amp; Interactive TUI
              </span>
              <h3 className="mt-3 text-lg font-semibold text-text">Run from GitHub (Node 22+)</h3>
              <pre className="mt-3 overflow-x-auto rounded-xl border border-white/[0.07] bg-bg/80 p-3 font-mono text-[11px] leading-6 text-text/90">
                <code>{`git clone ${repoUrl}.git\ncd GateLoom/server && npm ci && npm run build\nnode dist/src/cli/index.js tui`}</code>
              </pre>
              <Link className="btn btn-ghost mt-6 w-full justify-center" to="/docs">
                Full CLI &amp; MCP docs <ArrowRight size={15} />
              </Link>
            </article>
          </div>
        </div>
      </section>

      <FeedbackForm />

      <section className="py-16 sm:py-20">
        <div className="container-site">
          <div className="reveal glass-nav rounded-2xl border-accent/25 bg-gradient-to-br from-accent/[0.1] via-transparent to-transparent p-7 shadow-glow sm:p-10">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="kicker">Ready to inspect a repo?</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-text">
                  Start with the CLI or read the system design.
                </h2>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link className="btn btn-primary" to="/download">
                  Get GateLoom <ArrowRight size={15} />
                </Link>
                <Link className="btn btn-ghost" to="/docs">Read the docs</Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
