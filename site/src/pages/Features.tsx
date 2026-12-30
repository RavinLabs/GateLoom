import {
  ArrowRight,
  ArrowUpRight,
  Box,
  Braces,
  FileCheck2,
  FileText,
  GitBranch,
  Globe,
  LayoutDashboard,
  LockKeyhole,
  Network,
  ShieldCheck,
  Terminal,
  Workflow,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { FeaturesShowcase } from '../components/FeaturesShowcase';
import { repoUrl } from '../lib/github';

const capabilities = [
  {
    icon: Network,
    label: 'Cross-file',
    title: 'Connect the risk chain',
    text: 'Correlate CI/CD permissions, triggers and build args with containers, Kubernetes, Terraform/IaC, serverless, packages, secrets hygiene, and governance configs.',
  },
  {
    icon: Braces,
    label: 'Deterministic',
    title: 'Show exact file evidence',
    text: 'Span-aware YAML parsing, JSON syntax checks, and line-aware rules attach file paths, line numbers and snippets across all 8 categories.',
  },
  {
    icon: FileCheck2,
    label: 'Re-checked',
    title: 'Verify candidate patches',
    text: 'Re-parse and re-scan patched configuration. Confirm the target rule cleared and no new configured rule appeared.',
  },
  {
    icon: LockKeyhole,
    label: 'Auditable',
    title: 'Export a hash-chained receipt',
    text: 'Review scan events, patch attempts and verification results in a SHA-256 chained audit record.',
  },
  {
    icon: ShieldCheck,
    label: 'Honest limits',
    title: 'Mark unknowns for review',
    text: 'Changes that need a verified external SHA, image digest or architecture decision stay in manual review.',
  },
  {
    icon: GitBranch,
    label: 'Visual',
    title: 'Upgraded review workspaces',
    text: 'Full-viewport Blast-Radius Graph, PR-style Verified Patch Diff (Unified/Split, collapsible cards), Findings KPIs with severity chips & JSON export, client-side Audit Verify chain, and guided ComposerWelcome.',
  },
  {
    icon: ShieldCheck,
    label: 'GitHub App',
    title: 'GitHub App integration & direct PRs',
    text: 'One-click OAuth sign-in (RS256 JWT + 1-hour tokens, zero PATs), direct Composer tools (gateloom_github_list_repos, gateloom_github_read_file, gateloom_github_create_pr), and one-click Create Pull Request on gateloom/fix-* branches straight from Verified Patch Diff.',
  },
  {
    icon: Globe,
    label: 'Level 1 / 2',
    title: 'GateLoom Secure Browser',
    text: 'Built-in right-sidebar browser (← → ↻ ⌂, Omnibox, Zoom 50%–200%, bookmarks, per-user isolated history) with 7 live Composer browser tools, SSRF-safe A–F header audit, and Super Admin Level 2 toggle.',
  },
  {
    icon: FileText,
    label: 'Preview',
    title: 'Universal multi-format preview',
    text: 'Auto-opens on click with the real filename: Markdown + live Mermaid diagrams, SVG/Images (zoom + checkerboard), PDF, Excel/CSV, DOCX, PPTX (slides + speaker notes), JSON, and code with finding-line highlights.',
  },
  {
    icon: LayoutDashboard,
    label: 'Live SSE',
    title: 'Live Overview & security hardening',
    text: 'Tenant-scoped SSE auto-refreshes Overview, File Explorer & Composer sessions (workspace:changed, scan:saved, composer:sessions:changed). Backed by optional enc:v2: per-tenant AAD AES-256-GCM encryption (GATELOOM_DATA_KEY), Grade-A headers (nosniff, DENY, HSTS), and fast summary_json SQLite reads.',
  },
  {
    icon: Workflow,
    label: 'Composer v2',
    title: 'Parallel tabs, Steer & Queue & Context map',
    text: 'Run multiple isolated chats simultaneously (even on the same LLM model) with encrypted composer_sessions SQLite persistence, sliding Session History drawer, 4×4 Loom-Orbit status indicators, per-session Steer & Queue (Enter queues, Ctrl+Enter steers, drag-and-drop reorder, undo/edit), and an exact 2D squarified Context Panel with dynamic model budgets (32k–1M) and live provider usage.',
  },
  {
    icon: ShieldCheck,
    label: 'Human-in-the-Loop',
    title: 'Ask / Auto / Full approvals & MCQ questions',
    text: 'Toggle directly in the Composer dock between Ask for approval (confirm every edit/command), Auto approve (default — prompts only on serious/destructive tasks like PRs, workflows, or rm -rf), and Full access (zero prompts; secret/SSRF/repo guardrails stay on). Mid-loop gateloom_ask_user pauses cleanly with clickable MCQ options and a custom answer box.',
  },
  {
    icon: LayoutDashboard,
    label: 'OpenUI Lang',
    title: 'Real-time generative UI (28 components)',
    text: 'Replaces flat Markdown chat walls with live streaming @openuidev/react-lang dashboards: HeroBanner, StatRing, DonutChart, BarChart, SeverityBar, StepsTimeline, CompareCard (Before vs After), FindingCard, RepoCard, Tabs, Accordion, and interactive Buttons that run real Composer actions — all strictly Zod-typed with zero eval or raw HTML.',
  },
  {
    icon: Terminal,
    label: 'Security Suite',
    title: 'AST SAST, image scan, runtime & OSV.dev',
    text: 'Adaptive full-tree discovery (up to 60 files, 8× parallel, 2 MB lockfiles) pairs with 6-lockfile paginated OSV.dev CVEs (500 pkgs), TypeScript Compiler AST taint SAST, Trivy-backed container image scanning (with static fallback), SSRF-safe runtime/CSPM probing, SARIF 2.1.0 export, GitHub power ops (PR diff/comment, branches, search, CVE bump PRs), persistent SQLite repo caching, and automatic push webhook delta rescans.',
  },
  {
    icon: LockKeyhole,
    label: 'CLI + MCP',
    title: '49 Composer tools · 26 MCP tools · CLI & TUI sync',
    text: 'Run gateloom login to sync CLI scans directly to your signed-in web tenant, gateloom update (or /update in TUI) for SHA-256-verified updates, Unified PR Gate, AST reachability, npm tarball inspection, supply-chain behavior, polyglot-sast, Web Rule Editor (.gateloom/rules.yml), CI hardening auto-patches, runtime-probe, image-scan, export sarif, nested parallel subagents + parallel tools, and 26 MCP tools over stdio or HTTP /mcp.',
  },
];

const surfaces = [
  {
    icon: Terminal,
    title: 'CLI and terminal UI',
    detail: 'Scan GitHub repositories or local paths, inspect history, export diffs and work in an interactive terminal.',
    tag: 'npm run gate',
  },
  {
    icon: Workflow,
    title: 'Web dashboard',
    detail: 'Review scans, findings, the blast-radius graph, diffs, audit history, integrations and workspace context.',
    tag: 'React · React Flow',
  },
  {
    icon: Box,
    title: 'Desktop app',
    detail: 'Electron shell with the same web interface, OS Keychain persistence, built-in SHA-256-verified auto-updater (TitleBar download button + Settings → Updates changelog), and native OS permission prompts for .exe, .deb, .rpm, .AppImage, and .dmg.',
    tag: 'Electron · Auto-Update',
  },
  {
    icon: Braces,
    title: 'MCP server',
    detail: 'Expose scan and history tools to compatible AI clients over stdio or Streamable HTTP.',
    tag: 'npm run mcp',
  },
];

const comparison = [
  ['Inspect 8 universal config categories (up to 60 files/scan)', 'Per tool or file type', 'Yes · adaptive full-tree, 8× parallel, zero clone'],
  ['Correlate cross-file risks across 8 config categories', 'Usually separate checks', 'Yes · CF-001–CF-008 + posture checks'],
  ['App-level SAST & taint analysis', 'Separate SAST suite', 'Yes · TypeScript Compiler AST + taint tracking'],
  ['Scan dependency CVEs (lockfiles)', 'Common image-scanner focus', 'Yes · live OSV.dev (6 lockfiles, up to 500 pkgs)'],
  ['Container image & runtime/CSPM probes', 'Separate agent / CLI', 'Yes · Trivy JSON image-scan + SSRF-safe runtime-probe'],
  ['Kernel eBPF / full cloud IAM crawler', 'Dedicated runtime agents', 'No (static + HTTP/TLS probe by design)'],
  ['Export a SHA-256 hash-chained scan receipt', 'Tool-dependent', 'Yes · audit.json, git diff & SARIF 2.1.0'],
];

export function FeaturesPage() {
  return (
    <>
      <section className="page-hero">
        <div className="page-hero-glow pointer-events-none absolute inset-0 -z-10" />
        <div className="container-site max-w-4xl">
          <span className="kicker">
            <ShieldCheck size={14} /> Product capabilities
          </span>
          <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-[1.06] tracking-[-0.045em] text-text sm:text-6xl">
            See what changes when the files are read together.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-muted sm:text-lg sm:leading-8">
            GateLoom connects CI workflows to the containers they build, then gives you evidence, a bounded patch check and an audit trail to review.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/download" className="btn btn-primary px-5 py-3">
              Get GateLoom <ArrowRight size={16} />
            </Link>
            <Link to="/architecture" className="btn btn-ghost px-5 py-3">
              Explore the architecture
            </Link>
          </div>
        </div>
      </section>

      <FeaturesShowcase />

      <section className="section-band" id="features">
        <div className="container-site">
          <div className="section-header">
            <span className="kicker">What it does</span>
            <h2>Focused checks with traceable results.</h2>
            <p>
              Deterministic scanners establish findings. Optional model advice can add context to cross-file chains, but it does not change rule results.
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {capabilities.map(({ icon: Icon, label, title, text }, index) => (
              <article
                key={title}
                className={`reveal card flex h-full flex-col ${index ? `reveal-delay-${Math.min(index, 3)}` : ''}`}
              >
                <div className="mb-5 flex items-center justify-between gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl border border-accent/20 bg-accent/10 text-accent">
                    <Icon size={19} />
                  </span>
                  <span className="badge badge-accent">{label}</span>
                </div>
                <h3 className="text-base font-semibold text-text">{title}</h3>
                <p className="mt-2.5 text-sm leading-6 text-muted">{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section-band section-muted" id="surfaces">
        <div className="container-site">
          <div className="section-header">
            <span className="kicker">Use the same engine</span>
            <h2>Choose the interface that fits your workflow.</h2>
            <p>
              The website describes the project. Run the application locally or deploy the server yourself to scan repositories.
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {surfaces.map(({ icon: Icon, title, detail, tag }, index) => (
              <article
                key={title}
                className={`reveal card flex h-full flex-col ${index ? `reveal-delay-${Math.min(index, 3)}` : ''}`}
              >
                <span className="mb-5 grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-accent">
                  <Icon size={19} />
                </span>
                <h3 className="font-semibold text-text">{title}</h3>
                <p className="mt-2 flex-1 text-sm leading-6 text-muted">{detail}</p>
                <code className="mt-5 inline-flex self-start rounded-lg border border-white/[0.08] bg-bg/70 px-3 py-1.5 font-mono text-[11px] text-accent/90">
                  {tag}
                </code>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section-band" id="comparison">
        <div className="container-site">
          <div className="section-header">
            <span className="kicker">Where GateLoom fits</span>
            <h2>Connect existing checks instead of replacing them.</h2>
            <p>
              Keep single-file scanners, image vulnerability tools and runtime monitoring for their strengths. GateLoom adds a joined cross-file view across all 8 universal cloud-native configuration categories.
            </p>
          </div>
          <div className="glass-surface overflow-x-auto rounded-2xl">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead className="bg-white/[0.035]">
                <tr>
                  <th scope="col" className="px-5 py-4 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-faint">
                    Capability
                  </th>
                  <th scope="col" className="px-5 py-4 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-faint">
                    Other tool categories
                  </th>
                  <th scope="col" className="px-5 py-4 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-accent">
                    GateLoom
                  </th>
                </tr>
              </thead>
              <tbody>
                {comparison.map(([capability, other, gateLoom]) => (
                  <tr key={capability} className="border-t border-white/[0.07]">
                    <th scope="row" className="px-5 py-4 font-medium text-text">{capability}</th>
                    <td className="px-5 py-4 text-muted">{other}</td>
                    <td className="px-5 py-4 text-text/90">{gateLoom}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs leading-6 text-faint">
            This is a category-level scope comparison, not a feature-by-feature audit of every product.{' '}
            <a
              className="text-accent underline-offset-4 hover:underline"
              href={`${repoUrl}/blob/main/docs/COMPARISON.md`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Read the detailed comparison <ArrowUpRight className="inline" size={13} />
            </a>
          </p>
        </div>
      </section>

      <section className="pb-20 pt-2">
        <div className="container-site">
          <div className="reveal glass-nav flex flex-col gap-5 rounded-2xl border-accent/25 bg-gradient-to-br from-accent/[0.1] via-transparent to-transparent p-7 sm:flex-row sm:items-center sm:justify-between sm:p-9">
            <div>
              <p className="kicker">Start with a repository</p>
              <h2 className="mt-2 text-2xl font-semibold text-text">
                Download the current release or inspect the source.
              </h2>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link className="btn btn-primary" to="/download">
                Downloads <ArrowRight size={15} />
              </Link>
              <a className="btn btn-ghost" href={repoUrl} target="_blank" rel="noopener noreferrer">
                GitHub source <ArrowUpRight size={15} />
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
