import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Compass,
  GitBranch,
  Layers3,
  LockKeyhole,
  PackageSearch,
  Radar,
  ShieldCheck,
  Sparkles,
  TerminalSquare,
  Workflow,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLatestVersion } from '../lib/useLatestVersion';
import { issuesUrl, repoUrl } from '../lib/github';

type ColumnId = 'shipped' | 'working' | 'future';
type Category = 'All' | 'Scanner' | 'Supply Chain' | 'Policy' | 'Platform';

interface RoadmapItem {
  title: string;
  summary: string;
  category: Exclude<Category, 'All'>;
  column: ColumnId;
  tag?: string;
  icon: typeof ShieldCheck;
}

const ITEMS: RoadmapItem[] = [
  // Column 1: Already Shipped (auto-synced to latest GitHub release)
  {
    column: 'shipped',
    category: 'Scanner',
    title: '8-Category Cross-File Engine',
    summary: 'Adaptive full-tree discovery (60 files, 8× parallel, zero clone) with CF-001–CF-008 risk chains and Blast-Radius Graph.',
    tag: 'Latest',
    icon: GitBranch,
  },
  {
    column: 'shipped',
    category: 'Policy',
    title: 'Unified One-Pass PR Gate',
    summary: 'GitHub Check Run with up to 50 inline annotations, sticky comment, coverage pill, and PR-introduced delta filtering.',
    tag: 'Live',
    icon: ShieldCheck,
  },
  {
    column: 'shipped',
    category: 'Supply Chain',
    title: 'OSV.dev + AST CVE Reachability',
    summary: '6-lockfile paginated CVE lookup paired with real AST reachability (75% triage noise cut on sample Next.js/TS app).',
    tag: 'Verified',
    icon: PackageSearch,
  },
  {
    column: 'shipped',
    category: 'Supply Chain',
    title: 'Behavior & npm Tarball Inspector',
    summary: 'Levenshtein typosquats, install-script hooks, obfuscation, and in-memory registry.npmjs.org tarball checks (zero execution).',
    tag: 'Live',
    icon: Radar,
  },
  {
    column: 'shipped',
    category: 'Scanner',
    title: 'Polyglot SAST & Trivy Image Scan',
    summary: 'TS/JS AST taint SAST plus Python, Go, Java, Rust, and C/C++ rules; Trivy v0.77.0 OS/layer CVEs & SSRF-safe runtime probes.',
    tag: 'Live',
    icon: Layers3,
  },
  {
    column: 'shipped',
    category: 'Policy',
    title: '.gateloom/rules.yml & Web Rule Editor',
    summary: 'Org policy DSL with live YAML tester in Settings, one-click PR commit, CI hardening auto-patcher, and SARIF 2.1.0.',
    tag: 'Live',
    icon: Workflow,
  },
  {
    column: 'shipped',
    category: 'Platform',
    title: '48 Composer (6 Subagents) · 26 MCP · CLI · TUI',
    summary: 'Uncapped agent loop with up to 6 parallel subagents, agentId/parentAgentId tracing, OpenUI Lang (28 components), multi-tab TUI, Electron shell, and SHA-256 receipts.',
    tag: 'Apache-2.0',
    icon: TerminalSquare,
  },

  // Column 2: Working On It (Next / In Progress)
  {
    column: 'working',
    category: 'Supply Chain',
    title: 'PyPI, Go & Rust Tarball Inspection',
    summary: 'Extend in-memory archive inspection beyond npm to PyPI wheels/sdists, Go modules, and Cargo crates with zero execution.',
    tag: 'Next',
    icon: PackageSearch,
  },
  {
    column: 'working',
    category: 'Scanner',
    title: 'Inline Reachability Badges in UI',
    summary: 'Render REACHABLE / IMPORTED / UNREACHABLE chips beside every OSV-CVE row directly inside Overview and Findings.',
    tag: 'In progress',
    icon: Radar,
  },
  {
    column: 'working',
    category: 'Policy',
    title: 'One-Click CI Hardening PRs in UI',
    summary: 'Surface verified YAML auto-patches (timeout-minutes, persist-credentials: false, harden-runner) with a single Create PR button.',
    tag: 'Next',
    icon: Workflow,
  },
  {
    column: 'working',
    category: 'Policy',
    title: 'Repo-Backed Web Rule Editor',
    summary: 'Load an existing repo’s .gateloom/rules.yml into Settings and live-test rules against real scanned repository files.',
    tag: 'In progress',
    icon: ShieldCheck,
  },
  {
    column: 'working',
    category: 'Platform',
    title: 'Streaming --json & Trivy Timeout Flag',
    summary: 'Remove the 1 MB spawnSync buffer limit for huge monorepos and expose --timeout for uncached large container pulls.',
    tag: 'Planned',
    icon: TerminalSquare,
  },

  // Column 3: Future Goals (Engine v2 & Horizon)
  {
    column: 'future',
    category: 'Supply Chain',
    title: 'Transitive Reachability Graph (Depth 1–3)',
    summary: 'Trace app → direct dependency → vulnerable transitive package using lockfile edges for deeper triage precision.',
    tag: 'Engine v2',
    icon: GitBranch,
  },
  {
    column: 'future',
    category: 'Scanner',
    title: 'Inter-Procedural Multi-File Taint SAST',
    summary: 'Track untrusted user input across imported helper modules and middleware layers (TS/JS first, then Python & Go).',
    tag: 'Engine v2',
    icon: Layers3,
  },
  {
    column: 'future',
    category: 'Supply Chain',
    title: 'PR-Delta Supply-Chain Firewall',
    summary: 'Automatically inspect only newly added or bumped packages on every PR before merge to catch typosquats and risky hooks early.',
    tag: 'Engine v2',
    icon: Radar,
  },
  {
    column: 'future',
    category: 'Policy',
    title: 'SBOM (CycloneDX / SPDX) & VEX Export',
    summary: 'Generate standard Software Bills of Materials paired with GateLoom reachability verdicts as machine-readable VEX documents.',
    tag: 'Engine v2',
    icon: LockKeyhole,
  },
  {
    column: 'future',
    category: 'Policy',
    title: 'Starter Policy Packs (OWASP / SLSA)',
    summary: 'One-click .gateloom/rules.yml templates mapped to OWASP Top 10, SLSA baselines, and container hardening standards.',
    tag: 'Horizon',
    icon: Sparkles,
  },
  {
    column: 'future',
    category: 'Platform',
    title: 'Signed Receipts & Org Drift Alerts',
    summary: 'Optional Sigstore/cosign signing for audit.json, org-wide posture trends, and Slack/Discord drift alerts.',
    tag: 'Horizon',
    icon: ShieldCheck,
  },
  {
    column: 'future',
    category: 'Scanner',
    title: 'Optional Runtime Alert Correlation',
    summary: 'Ingest JSON alert streams from host Falco / Cilium Tetragon DaemonSets and map them onto the static Blast-Radius Graph.',
    tag: 'Horizon',
    icon: Radar,
  },
  {
    column: 'future',
    category: 'Platform',
    title: 'Multi-Container Scale Adapter',
    summary: 'Optional Redis + Postgres backend for teams scaling beyond a single Node 22 + SQLite WAL container.',
    tag: 'Horizon',
    icon: Layers3,
  },
];

const CATEGORIES: Category[] = ['All', 'Scanner', 'Supply Chain', 'Policy', 'Platform'];

const COLUMNS: Array<{
  id: ColumnId;
  title: string;
  subtitle: string;
  badge: string;
  accentText: string;
  accentDot: string;
  headerBorder: string;
  cardHover: string;
  barColor: string;
  pillClass: string;
}> = [
  {
    id: 'shipped',
    title: 'Already Shipped',
    subtitle: 'Live in latest release today',
    badge: 'SHIPPED',
    accentText: 'text-green',
    accentDot: 'bg-green shadow-[0_0_10px_rgba(74,222,128,0.75)]',
    headerBorder: 'border-t-green/60',
    cardHover: 'hover:border-green/35',
    barColor: 'bg-green',
    pillClass: 'border-green/30 bg-green/10 text-green',
  },
  {
    id: 'working',
    title: 'Working On It',
    subtitle: 'Active near-term depth',
    badge: 'IN PROGRESS',
    accentText: 'text-accent',
    accentDot: 'bg-accent shadow-[0_0_10px_rgba(52,211,153,0.75)] animate-pulse',
    headerBorder: 'border-t-accent/65',
    cardHover: 'hover:border-accent/40',
    barColor: 'bg-accent',
    pillClass: 'border-accent/30 bg-accent/10 text-accent',
  },
  {
    id: 'future',
    title: 'Future Goals',
    subtitle: 'Engine v2 & horizon vision',
    badge: 'ROADMAP',
    accentText: 'text-violet-300',
    accentDot: 'bg-violet-400 shadow-[0_0_10px_rgba(167,139,250,0.7)]',
    headerBorder: 'border-t-violet-400/65',
    cardHover: 'hover:border-violet-400/40',
    barColor: 'bg-violet-400',
    pillClass: 'border-violet-400/30 bg-violet-400/10 text-violet-300',
  },
];

export function RoadmapPage() {
  const [category, setCategory] = useState<Category>('All');
  const reduceMotion = useReducedMotion();
  const latestVersion = useLatestVersion();

  const filtered = category === 'All' ? ITEMS : ITEMS.filter((i) => i.category === category);
  const counts = {
    shipped: ITEMS.filter((i) => i.column === 'shipped').length,
    working: ITEMS.filter((i) => i.column === 'working').length,
    future: ITEMS.filter((i) => i.column === 'future').length,
  };
  const total = ITEMS.length;

  return (
    <>
      <section className="page-hero">
        <div className="page-hero-glow pointer-events-none absolute inset-0 -z-10" />
        <div className="container-site max-w-5xl">
          <span className="kicker">
            <Compass size={14} /> Public Roadmap
          </span>
          <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-[1.06] tracking-[-0.045em] text-text sm:text-6xl">
            What’s shipped, what’s next, and where GateLoom is going.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-muted sm:text-lg sm:leading-8">
            No fake delivery dates or buzzword promises — just a transparent engineering view of what already runs today, what we are actively building, and our Engine v2 horizon.
          </p>

          {/* Visual 3-segment proportional progress graphic */}
          <div className="glass-nav mt-8 rounded-2xl p-5 sm:p-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-mono font-semibold uppercase tracking-[0.12em] text-faint">
                Roadmap Distribution · {total} Capabilities
              </span>
              <div className="flex flex-wrap items-center gap-4 font-mono text-[11px]">
                <span className="inline-flex items-center gap-1.5 text-green">
                  <span className="h-2 w-2 rounded-full bg-green" /> {counts.shipped} shipped
                </span>
                <span className="inline-flex items-center gap-1.5 text-accent">
                  <span className="h-2 w-2 rounded-full bg-accent" /> {counts.working} working on it
                </span>
                <span className="inline-flex items-center gap-1.5 text-violet-300">
                  <span className="h-2 w-2 rounded-full bg-violet-400" /> {counts.future} future goals
                </span>
              </div>
            </div>
            <div className="flex h-3 w-full overflow-hidden rounded-full border border-white/[0.08] bg-bg/70 p-0.5">
              <motion.div
                initial={reduceMotion ? false : { width: 0 }}
                animate={{ width: `${(counts.shipped / total) * 100}%` }}
                transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                className="h-full rounded-l-full bg-green/85"
              />
              <motion.div
                initial={reduceMotion ? false : { width: 0 }}
                animate={{ width: `${(counts.working / total) * 100}%` }}
                transition={{ duration: 0.7, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
                className="mx-0.5 h-full bg-accent/85"
              />
              <motion.div
                initial={reduceMotion ? false : { width: 0 }}
                animate={{ width: `${(counts.future / total) * 100}%` }}
                transition={{ duration: 0.7, delay: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="h-full rounded-r-full bg-violet-400/85"
              />
            </div>
          </div>

          {/* Interactive category filter */}
          <div className="mt-7 flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter roadmap by category">
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(cat)}
                  className={`relative rounded-xl px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                    active ? 'text-accent' : 'text-muted hover:text-text'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="roadmap-filter-pill"
                      transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 -z-10 rounded-xl border border-accent/30 bg-accent/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]"
                    />
                  )}
                  {cat}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3-Column Visual Kanban Board */}
      <section className="section-band">
        <div className="container-site">
          <div className="grid gap-6 lg:grid-cols-3 lg:items-start">
            {COLUMNS.map((col, colIdx) => {
              const colItems = filtered.filter((i) => i.column === col.id);
              return (
                <div
                  key={col.id}
                  className={`glass-surface overflow-hidden rounded-2xl border-t-2 ${col.headerBorder}`}
                >
                  <div className="border-b border-white/[0.07] bg-white/[0.02] px-5 py-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className={`h-2.5 w-2.5 rounded-full ${col.accentDot}`} />
                        <h2 className="text-base font-semibold tracking-tight text-text">
                          {col.title}
                        </h2>
                      </div>
                      <span className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold ${col.pillClass}`}>
                        {colItems.length}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-faint">
                      {col.id === 'shipped' && latestVersion ? `Live in ${latestVersion} today` : col.subtitle}
                    </p>
                  </div>

                  <div className="grid gap-3 p-4">
                    {colItems.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-xs text-faint">
                        No items in {category} for this column.
                      </p>
                    ) : (
                      colItems.map(({ title, summary, category: itemCat, tag, icon: Icon }, idx) => (
                        <motion.article
                          key={title}
                          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: reduceMotion ? 0 : 0.24,
                            delay: reduceMotion ? 0 : colIdx * 0.05 + idx * 0.03,
                          }}
                          className={`group rounded-xl border border-white/[0.08] bg-bg/55 p-4 backdrop-blur-md transition-colors ${col.cardHover}`}
                        >
                          <div className="mb-2.5 flex items-center justify-between gap-2">
                            <span className={`grid h-8 w-8 place-items-center rounded-lg border ${col.pillClass}`}>
                              {col.id === 'shipped' ? <CheckCircle2 size={15} /> : <Icon size={15} />}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className="rounded border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-muted">
                                {itemCat}
                              </span>
                              {tag && (
                                <span className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${col.pillClass}`}>
                                  {tag === 'Latest' && latestVersion ? latestVersion : tag}
                                </span>
                              )}
                            </div>
                          </div>
                          <h3 className="text-sm font-semibold text-text">{title}</h3>
                          <p className="mt-1.5 text-xs leading-5 text-muted">{summary}</p>
                        </motion.article>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="glass-surface mt-8 flex flex-col gap-4 rounded-2xl p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
                Open-source priorities
              </p>
              <p className="mt-1 text-sm text-muted">
                Have a rule request, false positive, or Engine v2 idea? Help steer what ships next.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <a className="btn btn-primary" href={issuesUrl} target="_blank" rel="noopener noreferrer">
                Suggest a feature <ArrowUpRight size={15} />
              </a>
              <Link className="btn btn-ghost" to="/architecture#benchmarks">
                See real benchmarks <ArrowRight size={15} />
              </Link>
              <a className="btn btn-outline" href={`${repoUrl}/blob/main/docs/BENCHMARKS.md`} target="_blank" rel="noopener noreferrer">
                BENCHMARKS.md <ArrowUpRight size={14} />
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
