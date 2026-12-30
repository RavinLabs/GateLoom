import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Braces,
  Check,
  Code2,
  Copy,
  Download,
  Terminal,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { repoUrl } from '../lib/github';

const references = [
  { title: 'System architecture', description: 'Pipeline, agent roles, rule families, API and security boundaries.', path: 'docs/ARCHITECTURE.md', icon: Braces },
  { title: 'Detailed comparison', description: 'Scope and known limits alongside existing security tools.', path: 'docs/COMPARISON.md', icon: Code2 },
  { title: 'MCP server (26 tools)', description: 'Remote Streamable HTTP (/mcp) & local stdio setup, per-user SHA-256 hashed gl_mcp_... tokens, tenant_id isolation, and full 26-tool reference.', path: 'docs/MCP_SERVER.md', icon: Terminal },
  { title: 'Real benchmarks (cf198b1)', description: 'Measured API latency (2.19–3.55 ms), sample Next.js/TS app & GateLoom scans, 75% AST reachability cut, npm tarballs, Trivy, huggingface.co, and SSRF blocks.', path: 'docs/BENCHMARKS.md', icon: Code2 },
  { title: 'Power-user security suite', description: 'Adaptive full-tree scan (60 files), 6-lockfile OSV.dev CVEs, AST taint SAST, image scan, runtime/CSPM probe, SARIF 2.1.0, and verified benchmarks.', path: 'docs/POWER_USER_SECURITY_SUITE.md', icon: Code2 },
  { title: 'Universal scanners', description: '8 configuration categories, rule IDs, **/routes/** coverage, and up to 60 prioritized files per scan.', path: 'docs/UNIVERSAL_SCANNERS.md', icon: BookOpen },
  { title: 'Browser & preview', description: 'Secure Browser (Level 1/2), 7 browser agent tools, and multi-format previews.', path: 'docs/BROWSER_AND_PREVIEW.md', icon: Code2 },
  { title: 'Multi-agent Composer (6 subagents)', description: 'Uncapped 48-tool loop, gateloom_spawn_subagents (1–6 parallel), smart 3× loop guard, agentId/parentAgentId tracing, live Trajectory/Trace tree, and verified smoke test evidence.', path: 'docs/MULTI_AGENT_COMPOSER.md', icon: Terminal },
  { title: 'Composer & workspace', description: 'Uncapped autonomous 48-tool loop with gateloom_spawn_subagents (up to 6 parallel children), unique agentId/parentAgentId tracing, live Trajectory & Trace tree, animated collapsed Thinking banner, Steer & Queue, and encrypted composer_sessions SSE.', path: 'docs/COMPOSER_AND_WORKSPACE.md', icon: Terminal },
  { title: 'Streaming OpenUI Lang', description: 'Official @openuidev/react-lang integration, 28 Zod-typed dark-mode components, architecture diagram, and ready-to-try samples.', path: 'docs/OPENUI_LANG.md', icon: Braces },
  { title: 'GitHub App & SaaS', description: 'Minimum-privilege GitHub OAuth, __Host-gl_session cookies, sliding 90-day renewal, Active Devices manager, split MCP logout, Electron OS Keychain (safeStorage), step-up TOTP, enc:v2: AES-256-GCM, and persistent quotas.', path: 'docs/AUTH_AND_SAAS.md', icon: Braces },
  { title: 'Rule catalog', description: 'All 8 config categories (GH-*, CI-*, DF-*, DC-*, K8S-*, IAC-*, SRV-*, PKG-*, SEC-*, GOV-*).', path: 'server/src/scanner/README.md', icon: BookOpen },
  { title: 'CLI and terminal UI', description: 'Commands, flags, modes, output and exit codes.', path: 'server/src/cli/README.md', icon: Terminal },
  { title: 'MCP server', description: 'All 26 MCP tools (Unified PR Gate, AST reachability, npm tarball inspection, supply-chain behavior, polyglot SAST, custom rules DSL, CI auto-harden, OSV.dev, posture, SARIF, PR ops, image & runtime probes) over stdio or HTTP /mcp.', path: 'server/src/mcp/README.md', icon: Braces },
  { title: 'Deployment', description: 'Build and run the server and web application.', path: 'site/docs/DEPLOYMENT.md', icon: Download },
  { title: 'Contributing', description: 'Repository workflow and development standards.', path: 'CONTRIBUTING.md', icon: Code2 },
  { title: 'Security policy', description: 'Security boundaries and responsible reporting.', path: 'SECURITY.md', icon: BookOpen },
];

const QUICK_START = [
  'git clone https://github.com/RavinLabs/GateLoom.git',
  'cd GateLoom/server',
  'npm ci',
  'npm run gate -- scan https://github.com/owner/repo',
].join('\n');

export function DocsPage() {
  return (
    <>
      <section className="page-hero">
        <div className="page-hero-glow pointer-events-none absolute inset-0 -z-10" />
        <div className="container-site max-w-4xl">
          <span className="kicker">
            <BookOpen size={14} /> Documentation
          </span>
          <h1 className="mt-4 text-4xl font-semibold tracking-[-0.045em] text-text sm:text-6xl">
            From first scan to system internals.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-muted sm:text-lg sm:leading-8">
            Start with the command line, then follow the source documents for architecture, rules, deployment and integrations.
          </p>
        </div>
      </section>

      <section className="section-band">
        <div className="container-site">
          <div className="section-header">
            <span className="kicker">Quick start · Node.js 22</span>
            <h2>Run a public repository scan.</h2>
            <p>
              The CLI compiles the TypeScript server and scans a repository without requiring an LLM key.
            </p>
          </div>
          <div className="mx-auto grid max-w-4xl gap-5 lg:grid-cols-[1.15fr_0.85fr]">
            <div className="surface-panel p-6 sm:p-7">
              <div className="mb-4 flex items-center justify-between gap-3">
                <span className="font-mono text-[11px] font-semibold tracking-[0.12em] text-faint">
                  TERMINAL
                </span>
                <CopyCommand text={QUICK_START} />
              </div>
              <pre className="overflow-x-auto rounded-xl border border-white/[0.07] bg-bg/80 p-4 font-mono text-xs leading-7 text-text/90">
                <code>{QUICK_START}</code>
              </pre>
              <p className="mt-4 text-xs leading-6 text-faint">
                Replace <code className="text-accent">owner/repo</code> with the public repository you want to scan. For private repositories, use one of the documented GitHub access methods.
              </p>
            </div>
            <div className="surface-panel flex flex-col p-6 sm:p-7">
              <h3 className="text-lg font-semibold text-text">What you get</h3>
              <ul className="mt-4 grid flex-1 gap-3 text-sm text-muted">
                {[
                  'Findings with file and line evidence',
                  'Cross-file risk chains and blast-radius graph data',
                  'Candidate patches and a unified diff',
                  'Patch re-check result and audit receipt',
                ].map((item) => (
                  <li key={item} className="flex gap-2.5">
                    <Check size={16} className="mt-0.5 shrink-0 text-green" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-5 border-t border-white/[0.07] pt-4 text-xs leading-6 text-faint">
                Patch verification checks configured rules and syntax; it does not prove runtime correctness.
              </p>
              <Link
                to="/architecture"
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-accent transition hover:text-accent-strong"
              >
                See the pipeline <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="section-band section-muted">
        <div className="container-site">
          <div className="section-header">
            <span className="kicker">Source-of-truth references</span>
            <h2>Read the implementation docs.</h2>
            <p>These links open the version-controlled project documents on GitHub.</p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {references.map(({ title, description, path, icon: Icon }) => (
              <a
                key={path}
                href={`${repoUrl}/blob/main/${path}`}
                target="_blank"
                rel="noopener noreferrer"
                className="reveal card group flex h-full flex-col hover:border-accent/35"
              >
                <div className="flex items-center justify-between">
                  <span className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-accent">
                    <Icon size={17} />
                  </span>
                  <ArrowUpRight size={15} className="text-faint transition group-hover:text-accent" />
                </div>
                <h3 className="mt-5 font-semibold text-text">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted">{description}</p>
              </a>
            ))}
          </div>
        </div>
      </section>

      <section className="section-band">
        <div className="container-site">
          <div className="section-header">
            <span className="kicker">Integration map</span>
            <h2>Four entry points. One scan pipeline.</h2>
            <p>Use the interface that fits how the repository is managed.</p>
          </div>
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
            {[
              ['CLI / TUI', 'Commands: scan, header-scan, runtime-probe, image-scan, sast, export <diff|audit|sarif>, history, show, apply, undo, login, logout, update (/update in TUI), doctor, serve, tui, and --version.'],
              ['Web dashboard', 'Review scans, findings, graph, diff, audit, unified Composer diffs ([Review]), GET /api/usage quotas, and POST /api/github-app/create-pr.'],
              ['Desktop', 'Electron shell with GitHub | Local switch, built-in Chromium browser, OS Keychain (safeStorage), and SHA-256-verified in-app auto-updater (TitleBar icon + Settings → Updates).'],
              ['MCP & Composer tools', '49 live Composer tools (26 via MCP) including gateloom_spawn_subagents (max 6 parallel + nested parallel tools), gateloom_update_steps, Unified One-Pass PR Gate Check Runs, AST dependency reachability, in-memory npm tarball inspection, pre-advisory supply-chain behavior, polyglot SAST, Web Rule Editor (.gateloom/rules.yml), CI hardening auto-patcher, Trivy-backed image scan, SSRF-safe runtime probe, 6-lockfile OSV.dev CVEs, SARIF 2.1.0, and 7 browser tools.'],
            ].map(([title, body]) => (
              <article key={title} className="reveal card">
                <h3 className="font-semibold text-text">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted">{body}</p>
              </article>
            ))}
          </div>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link className="btn btn-primary" to="/download">
              Downloads and install <Download size={15} />
            </Link>
            <a
              className="btn btn-ghost"
              href={`${repoUrl}/blob/main/README.md`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Full README <ArrowUpRight size={15} />
            </a>
          </div>
        </div>
      </section>
    </>
  );
}

function CopyCommand({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-muted transition hover:border-accent/35 hover:text-accent"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1800);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? <Check size={12} className="text-green" /> : <Copy size={12} />}
      {copied ? 'Copied' : 'Copy command'}
    </button>
  );
}
