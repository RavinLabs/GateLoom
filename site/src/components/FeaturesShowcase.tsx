import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, FileDiff, FileText, GitBranch, Globe, Link2, LockKeyhole, ShieldCheck, Terminal } from 'lucide-react';

const TABS = [
  { id: 'graph', label: 'Risk Graph', icon: GitBranch },
  { id: 'suite', label: 'Security Suite', icon: Terminal },
  { id: 'patch', label: 'Patch Re-Check', icon: FileDiff },
  { id: 'browser', label: 'Secure Browser', icon: Globe },
  { id: 'preview', label: 'Universal Preview', icon: FileText },
  { id: 'audit', label: 'SHA-256 Receipt', icon: LockKeyhole },
] as const;

type TabId = typeof TABS[number]['id'];

/** Interactive live-animated infographic showcase for the Features page. */
export function FeaturesShowcase() {
  const [tab, setTab] = useState<TabId>('graph');
  const reduceMotion = useReducedMotion();

  return (
    <section className="section-band" id="showcase">
      <div className="container-site">
        <div className="section-header">
          <span className="kicker">Interactive preview</span>
          <h2>See how the engine visualizes risk.</h2>
          <p>Switch views to inspect the cross-file graph, bounded patch verification, and hash-chained audit receipt.</p>
        </div>

        <div className="mx-auto max-w-4xl">
          <div className="mb-5 flex justify-center">
            <div className="glass-surface inline-flex flex-wrap gap-1 rounded-2xl p-1.5" role="tablist" aria-label="Feature infographic views">
              {TABS.map(({ id, label, icon: Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(id)}
                    className={`relative inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                      active ? 'text-accent' : 'text-muted hover:text-text'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="features-showcase-tab"
                        transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 -z-10 rounded-xl border border-accent/30 bg-accent/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]"
                      />
                    )}
                    <Icon size={15} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="glass-nav overflow-hidden rounded-2xl p-5 sm:p-7">
            <AnimatePresence mode="wait">
              <motion.div
                key={tab}
                initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: reduceMotion ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
                {tab === 'graph' && <RiskGraphGraphic />}
                {tab === 'suite' && <SecuritySuiteGraphic />}
                {tab === 'patch' && <PatchGraphic />}
                {tab === 'browser' && <BrowserGraphic />}
                {tab === 'preview' && <PreviewGraphic />}
                {tab === 'audit' && <AuditReceiptGraphic />}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}

function RiskGraphGraphic() {
  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-faint">Blast-radius graph · illustrative</span>
        <span className="badge border-red/25 bg-red/10 text-red">CF-001 · CRITICAL</span>
      </div>
      <svg viewBox="0 0 780 230" className="h-auto w-full" role="img" aria-label="Illustrative universal cross-file risk graph linking CI/CD, container, and runtime/cloud configuration" fill="none">
        <defs>
          <linearGradient id="fs-red" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#f87171" stopOpacity="0.1" />
            <stop offset="50%" stopColor="#f87171" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#fca5a5" stopOpacity="0.1" />
          </linearGradient>
          <linearGradient id="fs-emerald" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#34d399" stopOpacity="0.1" />
            <stop offset="50%" stopColor="#34d399" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#6ee7b7" stopOpacity="0.1" />
          </linearGradient>
        </defs>

        <path d="M 218 115 L 292 115" stroke="rgba(255,255,255,0.12)" strokeWidth="2" />
        <path d="M 488 115 L 562 115" stroke="rgba(255,255,255,0.12)" strokeWidth="2" />
        <path className="ig-pulse-out-1" d="M 218 115 L 292 115" stroke="url(#fs-red)" strokeWidth="3" strokeLinecap="round" />
        <path className="ig-pulse-in-2" d="M 488 115 L 562 115" stroke="url(#fs-emerald)" strokeWidth="3" strokeLinecap="round" />

        <rect x="22" y="64" width="196" height="102" rx="16" fill="rgba(16,22,34,0.88)" stroke="rgba(167,139,250,0.4)" strokeWidth="1.3" />
        <text x="42" y="96" fill="#c4b5fd" fontFamily="JetBrains Mono, monospace" fontSize="10" fontWeight="700">SOURCE · GH-006</text>
        <text x="42" y="120" fill="#eef2f7" fontSize="14" fontWeight="600">release.yml</text>
        <text x="42" y="142" fill="#9aa6b8" fontFamily="JetBrains Mono, monospace" fontSize="10">--build-arg TOKEN</text>

        <rect x="292" y="54" width="196" height="122" rx="18" fill="rgba(30,16,20,0.75)" stroke="rgba(248,113,113,0.5)" strokeWidth="1.5" />
        <text x="312" y="88" fill="#fca5a5" fontFamily="JetBrains Mono, monospace" fontSize="10" fontWeight="700">BRIDGE · DF-003</text>
        <text x="312" y="114" fill="#eef2f7" fontSize="15" fontWeight="700">Dockerfile</text>
        <text x="312" y="136" fill="#fca5a5" fontFamily="JetBrains Mono, monospace" fontSize="10">ENV TOKEN=$TOKEN</text>
        <text x="312" y="156" fill="#9aa6b8" fontFamily="JetBrains Mono, monospace" fontSize="10">persisted in image</text>

        <rect x="562" y="64" width="196" height="102" rx="16" fill="rgba(12,26,22,0.82)" stroke="rgba(52,211,153,0.42)" strokeWidth="1.3" />
        <text x="582" y="96" fill="#6ee7b7" fontFamily="JetBrains Mono, monospace" fontSize="10" fontWeight="700">RUNTIME · COMPOSE</text>
        <text x="582" y="120" fill="#eef2f7" fontSize="14" fontWeight="600">api service</text>
        <text x="582" y="142" fill="#9aa6b8" fontFamily="JetBrains Mono, monospace" fontSize="10">image built from DF</text>
      </svg>
    </div>
  );
}

function SecuritySuiteGraphic() {
  const milestones = [
    ['Baseline (20-file cap)', '5 / 417', '0 pkgs', '0 (false Clean)'],
    ['Phase 1 (Adaptive + OSV)', '23 / 417', '120 pkgs', '3 findings'],
    ['Phase 2 (Paginated + routes)', '57 / 417', '500 pkgs', '6 real findings'],
  ];
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-faint">Real benchmark · RavinLabs/Corridor-Audit</span>
        <span className="badge badge-green">0 false positives on GateLoom</span>
      </div>
      <div className="overflow-x-auto rounded-xl border border-white/10 bg-bg/55">
        <table className="w-full min-w-[460px] text-left font-mono text-xs">
          <thead>
            <tr className="border-b border-white/[0.08] text-faint">
              <th className="px-4 py-2.5 font-medium">Milestone</th>
              <th className="px-4 py-2.5 font-medium">Files</th>
              <th className="px-4 py-2.5 font-medium">OSV.dev</th>
              <th className="px-4 py-2.5 font-medium">Outcome</th>
            </tr>
          </thead>
          <tbody>
            {milestones.map(([name, files, pkgs, outcome], idx) => (
              <tr key={name} className="border-b border-white/[0.05] last:border-0">
                <td className="px-4 py-2.5 text-text">{name}</td>
                <td className={`px-4 py-2.5 ${idx === 2 ? 'text-accent font-semibold' : 'text-muted'}`}>{files}</td>
                <td className={`px-4 py-2.5 ${idx === 2 ? 'text-accent font-semibold' : 'text-muted'}`}>{pkgs}</td>
                <td className="px-4 py-2.5 text-green">{outcome}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-2">
        {['46 Composer tools', '25 MCP tools', 'Native PR Gate', 'AST reachability', 'Supply-chain behavior', 'Polyglot SAST', '.gateloom/rules.yml', 'CI runner hardening'].map((tag) => (
          <span key={tag} className="inline-flex items-center gap-1.5 rounded-lg border border-accent/25 bg-accent/[0.08] px-2.5 py-1 font-mono text-[11px] text-accent">
            <Check size={12} /> {tag}
          </span>
        ))}
      </div>
    </div>
  );
}

function PatchGraphic() {
  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-faint">Candidate patch · re-scanned in memory</span>
        <span className="badge badge-green">DF-003 cleared</span>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-red/20 bg-red/[0.05] p-4 font-mono text-xs leading-6">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-red">Before</p>
          <p className="text-muted">FROM node:22-alpine</p>
          <p className="rounded bg-red/15 px-2 text-red">- ARG TOKEN</p>
          <p className="rounded bg-red/15 px-2 text-red">- ENV TOKEN=$TOKEN</p>
        </div>
        <div className="rounded-xl border border-accent/25 bg-accent/[0.06] p-4 font-mono text-xs leading-6">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-accent">After</p>
          <p className="text-muted">FROM node:22-alpine</p>
          <p className="rounded bg-accent/15 px-2 text-accent">+ RUN --mount=type=secret,id=token \</p>
          <p className="rounded bg-accent/15 px-2 text-accent">+ &nbsp;&nbsp;npm ci --silent</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2.5 pt-1">
        {['Unified / Split diff', 'One-click Create PR', 'gateloom/fix-* branch', 'Target rule cleared', '0 new regressions'].map((check) => (
          <span key={check} className="inline-flex items-center gap-1.5 rounded-lg border border-accent/25 bg-accent/[0.08] px-3 py-1.5 font-mono text-[11px] text-accent">
            <Check size={13} /> {check}
          </span>
        ))}
      </div>
    </div>
  );
}

function BrowserGraphic() {
  const checks = [
    ['HSTS', 'PASS', 'max-age=31536000'],
    ['Content-Security-Policy', 'PASS', "default-src 'self'"],
    ['X-Content-Type-Options', 'PASS', 'nosniff'],
    ['X-Frame-Options', 'PASS', 'DENY'],
  ];
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-faint">GateLoom Secure Browser · Level 1 + Admin Level 2</span>
        <span className="badge badge-accent">Grade A · SSRF-safe</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-bg/65 px-3.5 py-2.5 font-mono text-xs text-muted">
        <span className="text-text/70">← → ↻ ⌂</span>
        <span className="mx-1 h-4 w-px bg-white/10" aria-hidden="true" />
        <span className="flex-1 truncate text-accent">https://gateloom.averqel.com</span>
        <span className="rounded-md border border-white/10 px-2 py-0.5 text-[10px]">Zoom 50%–200%</span>
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {checks.map(([name, status, val]) => (
          <div key={name} className="flex items-center justify-between gap-3 rounded-xl border border-accent/20 bg-bg/55 px-3.5 py-2.5">
            <div>
              <p className="text-xs font-semibold text-text">{name}</p>
              <p className="font-mono text-[10px] text-faint">{val}</p>
            </div>
            <span className="rounded border border-accent/30 bg-accent/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-accent">{status}</span>
          </div>
        ))}
      </div>
      <p className="font-mono text-[11px] text-faint">
        Per-user isolated history, bookmarks, and Super Admin toggle for Level 2 headless browser mode.
      </p>
    </div>
  );
}

function PreviewGraphic() {
  const formats = [
    ['Markdown + Mermaid', 'Live sanitized SVG diagrams'],
    ['SVG & Images', 'Zoom + checkerboard alpha view'],
    ['PDF', 'Native inline page preview'],
    ['Excel / CSV', 'Multi-sheet spreadsheet grid'],
    ['DOCX', 'Formatted document rendering'],
    ['PPTX', 'Slides + speaker notes'],
    ['JSON & Code', 'Finding-line highlights'],
  ];
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-faint">Universal multi-format preview · auto-opens on click</span>
        <span className="badge badge-green">Lazy-loaded · XSS-safe</span>
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {formats.map(([title, desc]) => (
          <div key={title} className="rounded-xl border border-white/10 bg-bg/55 p-3.5">
            <p className="text-xs font-semibold text-text">{title}</p>
            <p className="mt-1 text-[11px] text-muted">{desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function AuditReceiptGraphic() {
  const blocks = [
    ['01', 'COLLECT', '9a4f…c21e'],
    ['02', 'CORRELATE', '3d1b…78f0'],
    ['03', 'VERIFY', 'e7c2…09a4'],
    ['04', 'SEAL', '5b8d…f14c'],
  ];
  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-faint">audit.json · SHA-256 hash chain</span>
        <span className="badge badge-accent"><ShieldCheck size={12} /> Tamper-evident</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        {blocks.map(([num, label, hash], idx) => (
          <div key={num} className="relative rounded-xl border border-accent/20 bg-bg/55 p-4">
            <div className="flex items-center justify-between font-mono text-[10px] text-faint">
              <span>BLOCK {num}</span>
              {idx < blocks.length - 1 && <Link2 size={12} className="text-accent/70" />}
            </div>
            <p className="mt-2 font-semibold text-text">{label}</p>
            <p className="mt-1 font-mono text-[11px] text-accent">{hash}</p>
          </div>
        ))}
      </div>
      <p className="font-mono text-[11px] text-faint">
        Each event hashes the previous block digest so post-scan edits fail client-side Verify chain (export JSON / CSV).
      </p>
    </div>
  );
}
