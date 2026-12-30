import {
  AlertTriangle,
  ArrowRight,
  Check,
  FileCode2,
  GitBranch,
  ShieldCheck,
  Workflow,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { GitHubStars } from './GitHubStars';
import { LatestBundleButton } from './ReleaseDownloads';

const evidence = [
  {
    title: 'Workflow',
    path: '.github/workflows/release.yml',
    icon: Workflow,
    topBorder: 'border-t-accent/55',
    iconTone: 'text-accent bg-accent/10 border-accent/20',
    lines: ['build:', '  run: docker build', '  --build-arg TOKEN=***'],
    flagged: 2,
  },
  {
    title: 'Dockerfile',
    path: 'Dockerfile',
    icon: FileCode2,
    topBorder: 'border-t-violet-400/55',
    iconTone: 'text-violet-300 bg-violet-400/10 border-violet-400/20',
    lines: ['FROM node:22-alpine', 'ARG TOKEN', 'ENV TOKEN=$TOKEN'],
    flagged: 2,
  },
];

export function Hero() {
  return (
    <section className="page-hero">
      <div className="page-hero-glow pointer-events-none absolute inset-0 -z-10" />
      <div className="container-site">
        <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-16">
          <div className="max-w-[580px]">
            <div className="glass-surface inline-flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-[11px] font-medium text-muted">
              <span className="grid h-5 w-5 place-items-center rounded-md border border-accent/25 bg-accent/10 text-accent">
                <GitBranch size={11} />
              </span>
              <span className="uppercase tracking-[0.08em]">Open source pipeline security</span>
              <span className="h-3.5 w-px bg-white/15" aria-hidden="true" />
              <span className="font-mono text-faint">RavinLabs</span>
            </div>

            <h1 className="mt-7 text-[clamp(42px,5.6vw,72px)] font-semibold leading-[1.01] tracking-[-0.055em] text-text">
              Trace the risk
              <span className="mt-1.5 block text-accent">between your files.</span>
            </h1>

            <p className="mt-6 max-w-[490px] text-base leading-7 text-muted sm:text-lg sm:leading-8">
              GateLoom connects 8 universal configuration categories — CI/CD, containers, Kubernetes, IaC, serverless, dependencies, secrets hygiene, and governance — in memory with zero cloning, then re-checks candidate patches.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <LatestBundleButton className="min-h-[46px] px-5" />
              <Link to="/architecture" className="btn btn-ghost min-h-[46px] px-5">
                Explore the pipeline <ArrowRight size={15} />
              </Link>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3 text-xs text-faint">
              <span className="inline-flex items-center gap-2 text-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-green shadow-[0_0_8px_rgba(74,222,128,0.65)]" />
                Apache-2.0 licensed
              </span>
              <span className="h-3 w-px bg-white/15" aria-hidden="true" />
              <span>Core scans need no model key</span>
              <GitHubStars />
            </div>
          </div>

          <HeroTrace />
        </div>

        <div className="mt-14 flex flex-wrap items-center gap-3 border-t border-white/[0.07] pt-6 text-xs text-muted sm:gap-4">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-faint">
            8 categories · up to 60 files/scan · OSV.dev CVEs
          </span>
          <span className="inline-flex items-center gap-1.5 text-text">
            <Workflow size={14} className="text-accent" /> CI/CD
          </span>
          <span className="inline-flex items-center gap-1.5 text-text">
            <FileCode2 size={14} className="text-violet-300" /> Containers
          </span>
          <span className="inline-flex items-center gap-1.5 text-text">
            <ShieldCheck size={14} className="text-green" /> K8s &amp; Helm
          </span>
          <span className="text-text/90">IaC · Terraform</span>
          <span className="text-text/90">Serverless</span>
          <span className="text-text/90">Supply Chain</span>
          <span className="text-text/90">Secrets &amp; Headers</span>
          <span className="text-text/90">Governance</span>
          <span className="hidden text-faint md:ml-auto md:inline">→</span>
          <strong className="font-mono text-[11px] font-semibold text-accent md:ml-0">
            Universal cross-file graph
          </strong>
        </div>
      </div>
    </section>
  );
}

function HeroTrace() {
  return (
    <div
      className="relative mx-auto w-full max-w-[630px]"
      role="group"
      aria-label="Illustrative cross-file risk finding and patch review"
    >
      <div
        className="pointer-events-none absolute -inset-2 -z-10 rounded-3xl border border-accent/10 bg-gradient-to-br from-accent/[0.05] via-transparent to-green/[0.03] rotate-[1.4deg]"
        aria-hidden="true"
      />

      <div className="glass-nav overflow-hidden rounded-2xl">
        <div className="flex h-11 items-center justify-between border-b border-white/[0.07] bg-white/[0.02] px-4">
          <div className="flex gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-red/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-green/80" />
          </div>
          <span className="font-mono text-[10px] tracking-[0.12em] text-faint">
            <span className="text-text">GATELOOM</span> / SCAN TRACE
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.08em] text-muted">
            <span className="hero-status-dot h-1.5 w-1.5 rounded-full bg-green shadow-[0_0_8px_rgba(74,222,128,0.7)]" />
            EXAMPLE
          </span>
        </div>

        <div className="p-5 sm:p-6">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <span className="font-mono text-[10px] tracking-[0.14em] text-faint">
                CONNECTED EVIDENCE
              </span>
              <h2 className="mt-1 text-xl font-semibold tracking-tight text-text">
                One risk. Two files.
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-red/25 bg-red/10 px-2.5 py-1 font-mono text-[11px] font-medium text-red">
              <GitBranch size={12} /> CF-001
            </span>
          </div>

          <div className="grid items-center gap-3 sm:grid-cols-[minmax(0,1fr)_34px_minmax(0,1fr)]">
            <EvidenceCard item={evidence[0]} index={0} />
            <div className="hidden items-center justify-center sm:flex" aria-hidden="true">
              <div className="relative h-px w-full bg-gradient-to-r from-accent/25 to-accent">
                <span className="hero-signal-dot absolute -top-[2px] left-0 h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_8px_rgba(52,211,153,0.85)]" />
              </div>
              <ArrowRight size={13} className="-ml-1 shrink-0 text-accent" />
            </div>
            <EvidenceCard item={evidence[1]} index={1} />
          </div>

          <div className="mt-4 grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-red/20 bg-red/[0.06] px-4 py-3">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-red/15 text-red">
              <AlertTriangle size={14} />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-text">
                Secret build argument reaches image configuration
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                CI/CD → Container / Cloud config · critical chain
              </p>
            </div>
            <span className="rounded border border-red/25 bg-red/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-red">
              CRITICAL
            </span>
          </div>

          <div className="mt-3 grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-green/20 bg-green/[0.045] px-4 py-3">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-green/15 text-green">
              <Check size={14} />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-text">Patch check completed</p>
              <p className="mt-0.5 text-[11px] text-muted">
                Target rule cleared · no new configured rules
              </p>
            </div>
            <span className="rounded border border-green/25 bg-green/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-green">
              REVIEW
            </span>
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-end gap-2.5 font-mono text-[10px] tracking-[0.1em] text-faint">
        <span className="inline-flex items-center gap-1.5 text-accent/85">
          <ShieldCheck size={12} /> DETERMINISTIC RULES
        </span>
        <span aria-hidden="true">·</span>
        <span>ILLUSTRATIVE EXAMPLE</span>
      </div>
    </div>
  );
}

function EvidenceCard({ item, index }: { item: typeof evidence[number]; index: number }) {
  const Icon = item.icon;
  return (
    <article
      className={`min-w-0 overflow-hidden rounded-xl border border-white/[0.1] border-t-2 bg-bg/55 p-3 backdrop-blur-md ${item.topBorder}`}
    >
      <div className="flex items-center gap-2 text-xs font-semibold text-text">
        <span className={`grid h-6 w-6 place-items-center rounded-md border ${item.iconTone}`}>
          <Icon size={13} />
        </span>
        <span>{item.title}</span>
        <span className="ml-auto font-mono text-[10px] text-faint">0{index + 1}</span>
      </div>
      <p className="mt-2 truncate font-mono text-[10px] text-faint">{item.path}</p>
      <pre className="mt-2 space-y-1 overflow-hidden font-mono text-[10px] leading-4">
        {item.lines.map((line, lineIndex) => (
          <code
            key={line}
            className={`block truncate rounded px-1.5 py-0.5 ${
              lineIndex === item.flagged
                ? 'border-l-2 border-red bg-red/10 text-red/95'
                : 'text-muted'
            }`}
          >
            {line}
          </code>
        ))}
      </pre>
    </article>
  );
}
