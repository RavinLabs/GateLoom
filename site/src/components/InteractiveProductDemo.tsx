import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  Blocks,
  CheckCircle2,
  GitPullRequest,
  KeyRound,
  Layers3,
  Pause,
  Play,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TerminalSquare,
} from 'lucide-react';

interface Chapter {
  id: string;
  num: string;
  label: string;
  url: string;
  caption: string;
  icon: typeof Activity;
}

const CHAPTERS: Chapter[] = [
  {
    id: 'overview',
    num: '01',
    label: 'Overview',
    url: 'gateloom.averqel.com/app',
    caption: 'Adaptive full-tree scan, coverage micro-pills & blast-radius graph',
    icon: Activity,
  },
  {
    id: 'composer',
    num: '02',
    label: 'Composer',
    url: 'gateloom.averqel.com/app#composer',
    caption: '47 callable tools with live streaming OpenUI cards & approvals',
    icon: Sparkles,
  },
  {
    id: 'pr-gate',
    num: '03',
    label: 'PR Gate',
    url: 'github.com/org/repo/pull/42',
    caption: 'Automatic Check Run pill + sticky summary comment in ~4 seconds',
    icon: GitPullRequest,
  },
  {
    id: 'mcp',
    num: '04',
    label: 'MCP Server',
    url: 'gateloom.averqel.com/mcp',
    caption: 'Per-user gl_mcp_… tokens with SHA-256 hashing & 26 isolated tools',
    icon: Blocks,
  },
  {
    id: 'devices',
    num: '05',
    label: 'Devices & Auth',
    url: 'gateloom.averqel.com/app#profile',
    caption: '__Host- cookies, 90d sliding renewal, safeStorage & split sign-out',
    icon: Smartphone,
  },
];

const CHAPTER_DURATION_MS = 5600;

export function InteractiveProductDemo() {
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [promptIdx, setPromptIdx] = useState(0);

  const chapter = CHAPTERS[index];

  useEffect(() => {
    if (!playing || reduceMotion) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % CHAPTERS.length);
    }, CHAPTER_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [playing, reduceMotion]);

  const COMPOSER_SAMPLES = [
    {
      prompt: 'Run dependency reachability on this repo and inspect the chalk tarball',
      tools: ['gateloom_reachability_audit', 'gateloom_inspect_tarball'],
      resultTitle: 'Noise filtered — 75% fewer blocking alerts',
      lines: [
        ['OSV.dev CVEs found', '4 packages'],
        ['AST reachable', '1 critical (imported & called)'],
        ['Direct-unreachable', '3 noise (filtered out)'],
        ['inspect_tarball("chalk")', '0 findings · in-memory'],
      ],
    },
    {
      prompt: 'Check repo posture and open a CVE version-bump PR if a fix exists',
      tools: ['gateloom_repo_posture', 'gateloom_github_bump_cve_pr'],
      resultTitle: 'Posture verified · approval-gated PR ready',
      lines: [
        ['Branch protection', 'enabled (1 review required)'],
        ['Secret scanning', 'active'],
        ['CI / CODEOWNERS', 'present'],
        ['Bump PR mode', 'Ask approval before write'],
      ],
    },
  ];

  const activeSample = COMPOSER_SAMPLES[promptIdx];

  return (
    <section id="demo" className="section-band pt-6">
      <div className="container-site">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="kicker">Interactive walkthrough · 60fps</span>
            <h2 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-text sm:text-3xl">
              See GateLoom in action — zero signup required.
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/[0.14] bg-white/[0.04] px-3.5 text-xs font-medium text-text transition hover:border-accent/40 hover:bg-accent/10"
            aria-label={playing ? 'Pause walkthrough' : 'Play walkthrough'}
          >
            {playing ? <Pause size={13} /> : <Play size={13} />}
            <span>{playing ? 'Auto-playing' : 'Paused'}</span>
          </button>
        </div>

        {/* Sleek Dark Browser Frame */}
        <div className="overflow-hidden rounded-2xl border border-white/[0.12] bg-[#070b12] shadow-[0_32px_90px_-30px_rgba(56,189,248,0.28)]">
          {/* Top Chrome Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-white/[0.025] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#f87171]/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#fbbf24]/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#34d399]/80" />
              <div className="ml-2 hidden items-center gap-2 rounded-lg border border-white/[0.08] bg-black/40 px-3 py-1 font-mono text-[11px] text-muted sm:flex">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span>https://{chapter.url}</span>
              </div>
            </div>
            <span className="rounded-full border border-white/[0.1] bg-white/[0.03] px-2.5 py-0.5 font-mono text-[10px] text-muted">
              Illustrative product preview
            </span>
          </div>

          {/* Animated Stage */}
          <div className="relative min-h-[340px] overflow-hidden bg-[radial-gradient(circle_at_top_right,rgba(56,189,248,0.12),transparent_42%),radial-gradient(circle_at_bottom_left,rgba(16,185,129,0.08),transparent_45%)] p-5 sm:p-7">
            <AnimatePresence mode="wait">
              <motion.div
                key={chapter.id}
                initial={reduceMotion ? false : { opacity: 0, y: 14, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -10, scale: 0.99 }}
                transition={{ duration: reduceMotion ? 0 : 0.32, ease: [0.16, 1, 0.3, 1] }}
                className="mx-auto max-w-4xl"
              >
                {chapter.id === 'overview' && (
                  <div className="grid gap-4 md:grid-cols-[1.2fr_0.8fr]">
                    <div className="rounded-xl border border-white/[0.1] bg-[#0b111c]/90 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-text">Adaptive Full-Tree Scan</span>
                        <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                          Audit chain VALID
                        </span>
                      </div>
                      <div className="mt-4 grid grid-cols-3 gap-2.5">
                        {[
                          ['Files Scanned', '57 / 417', 'text-accent'],
                          ['CVEs Audited', '500 pkgs', 'text-emerald-300'],
                          ['Active Chains', 'CF-001–008', 'text-amber-300'],
                        ].map(([k, v, cls]) => (
                          <div key={k} className="rounded-lg border border-white/[0.08] bg-black/35 p-3">
                            <div className="text-[10.5px] text-muted">{k}</div>
                            <div className={`mt-1 font-mono text-sm font-semibold ${cls}`}>{v}</div>
                          </div>
                        ))}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {['Node.js', 'TypeScript', 'Docker', 'GitHub Actions', 'OSV.dev (6 lockfiles)', 'CI=yes'].map((pill) => (
                          <span key={pill} className="rounded-full border border-white/[0.1] bg-white/[0.04] px-2.5 py-0.5 font-mono text-[10px] text-slate-300">
                            {pill}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="flex flex-col justify-between rounded-xl border border-white/[0.1] bg-[#0b111c]/90 p-4">
                      <div className="flex items-center gap-2 text-xs font-semibold text-text">
                        <Layers3 size={14} className="text-accent" />
                        <span>Blast-Radius Chain</span>
                      </div>
                      <div className="my-4 space-y-2 font-mono text-[11px]">
                        <div className="rounded-lg border border-rose-400/30 bg-rose-400/10 px-3 py-2 text-rose-200">
                          .github/workflows/ci.yml → write-all
                        </div>
                        <div className="pl-4 text-muted">↓ feeds untrusted artifact</div>
                        <div className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-amber-200">
                          Dockerfile → unpinned base image
                        </div>
                      </div>
                      <div className="text-[11px] text-emerald-300">
                        Verified patch re-parsed in memory · zero repo clone
                      </div>
                    </div>
                  </div>
                )}

                {chapter.id === 'composer' && (
                  <div className="rounded-xl border border-white/[0.1] bg-[#0b111c]/95 p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
                      <div className="flex items-center gap-2 text-xs font-semibold text-text">
                        <Sparkles size={14} className="text-accent" />
                        <span>Composer · 47 Callable Tools</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {COMPOSER_SAMPLES.map((s, idx) => (
                          <button
                            key={s.prompt}
                            type="button"
                            onClick={() => {
                              setPromptIdx(idx);
                              setPlaying(false);
                            }}
                            className={`rounded-md px-2.5 py-1 text-[10.5px] font-medium transition ${
                              promptIdx === idx
                                ? 'bg-accent/20 text-accent border border-accent/35'
                                : 'border border-white/[0.08] text-muted hover:text-text'
                            }`}
                          >
                            Prompt {idx + 1}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* User Prompt Bubble */}
                    <div className="mt-4 flex justify-end">
                      <div className="max-w-xl rounded-2xl rounded-tr-sm border border-accent/30 bg-accent/[0.12] px-4 py-2.5 text-xs sm:text-sm text-text">
                        “{activeSample.prompt}”
                      </div>
                    </div>

                    {/* Tool Calls Strip */}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {activeSample.tools.map((t) => (
                        <span key={t} className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 font-mono text-[10.5px] text-emerald-200">
                          <TerminalSquare size={11} />
                          {t}
                        </span>
                      ))}
                    </div>

                    {/* Streaming Result Card */}
                    <div className="mt-3 rounded-xl border border-white/[0.1] bg-black/40 p-3.5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                        <CheckCircle2 size={14} />
                        <span>{activeSample.resultTitle}</span>
                      </div>
                      <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                        {activeSample.lines.map(([label, val]) => (
                          <div key={label} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[11px]">
                            <span className="text-muted">{label}</span>
                            <span className="font-mono font-medium text-text">{val}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {chapter.id === 'pr-gate' && (
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-xl border border-emerald-400/30 bg-[#0b111c]/95 p-4">
                      <div className="flex items-center gap-2.5">
                        <CheckCircle2 size={20} className="text-emerald-400" />
                        <div>
                          <div className="text-sm font-semibold text-text">GateLoom Security Gate</div>
                          <div className="text-[11px] text-emerald-300">Passed: 0 blocking PR-introduced findings</div>
                        </div>
                      </div>
                      <div className="mt-4 space-y-2 text-[11.5px]">
                        <div className="flex justify-between rounded-lg bg-black/35 px-3 py-2">
                          <span className="text-muted">GitHub App Check Run</span>
                          <span className="font-mono text-emerald-300">completed · success</span>
                        </div>
                        <div className="flex justify-between rounded-lg bg-black/35 px-3 py-2">
                          <span className="text-muted">Webhook turnaround</span>
                          <span className="font-mono text-accent">~4 seconds</span>
                        </div>
                        <div className="flex justify-between rounded-lg bg-black/35 px-3 py-2">
                          <span className="text-muted">Pre-existing backlog</span>
                          <span className="font-mono text-slate-300">non-blocking</span>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/[0.1] bg-[#0b111c]/95 p-4">
                      <div className="flex items-center gap-2 text-xs font-semibold text-text">
                        <GitPullRequest size={14} className="text-accent" />
                        <span>gateloom-security[bot] · Sticky PR Comment</span>
                      </div>
                      <div className="mt-3 rounded-lg border border-white/[0.08] bg-black/40 p-3 font-mono text-[11px] leading-6 text-slate-300">
                        <div>Decision: <span className="text-emerald-300">SUCCESS</span> (fail on high+)</div>
                        <div>PR-Introduced: <span className="text-text">0 blocking</span></div>
                        <div>Reachability: <span className="text-accent">0 reachable · 6 filtered</span></div>
                        <div>Receipt: <span className="text-emerald-300">SHA-256 chain valid</span></div>
                      </div>
                    </div>
                  </div>
                )}

                {chapter.id === 'mcp' && (
                  <div className="grid gap-4 md:grid-cols-[0.95fr_1.05fr]">
                    <div className="rounded-xl border border-accent/25 bg-[#0b111c]/95 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-xs font-semibold text-text">
                          <KeyRound size={14} className="text-accent" />
                          Personal MCP Token
                        </span>
                        <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                          Active · 90d
                        </span>
                      </div>
                      <div className="mt-3 rounded-lg border border-white/[0.1] bg-black/45 px-3 py-2 font-mono text-[11.5px] text-accent">
                        gl_mcp_9xK2p...•••••••••
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5 font-mono text-[10px] text-emerald-200">
                        <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-0.5">SHA-256 hashed</span>
                        <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-0.5">401 auth required</span>
                        <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-0.5">60/min limit</span>
                      </div>
                    </div>

                    <div className="overflow-hidden rounded-xl border border-white/[0.1] bg-black/55">
                      <div className="border-b border-white/[0.08] bg-white/[0.03] px-3.5 py-2 font-mono text-[10.5px] text-muted">
                        VS Code · Cursor · Claude · Antigravity
                      </div>
                      <pre className="p-3.5 font-mono text-[11px] leading-5 text-slate-200">
{`{
  "mcpServers": {
    "gateloom-remote": {
      "url": "https://gateloom.averqel.com/mcp",
      "headers": {
        "Authorization": "Bearer gl_mcp_..."
      }
    }
  }
}`}
                      </pre>
                    </div>
                  </div>
                )}

                {chapter.id === 'devices' && (
                  <div className="rounded-xl border border-white/[0.1] bg-[#0b111c]/95 p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-text">
                        <ShieldCheck size={14} className="text-emerald-300" />
                        Active Devices &amp; Sessions
                      </span>
                      <span className="font-mono text-[10.5px] text-accent">__Host-gl_session · 90d sliding</span>
                    </div>
                    <div className="mt-3 space-y-2">
                      {[
                        ['Chrome on Linux', 'web', 'This device', true],
                        ['GateLoom Desktop', 'electron', 'OS Keychain (safeStorage)', false],
                        ['Cursor MCP Client', 'mcp', 'gl_mcp_… (isolated)', false],
                      ].map(([name, kind, note, current]) => (
                        <div key={String(name)} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-black/40 px-3.5 py-2.5 text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-text">{name}</span>
                            <span className="rounded border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[9.5px] uppercase text-muted">
                              {kind}
                            </span>
                            {current && (
                              <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-[10px] text-emerald-300">
                                {note}
                              </span>
                            )}
                            {!current && <span className="text-[11px] text-muted">{note}</span>}
                          </div>
                          {!current && (
                            <span className="rounded-md border border-rose-400/30 bg-rose-400/10 px-2 py-0.5 text-[10.5px] text-rose-200">
                              Revoke
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                      <span className="rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 py-1.5 text-slate-200">
                        Sign out browsers/apps (keep MCP)
                      </span>
                      <span className="rounded-lg border border-rose-400/30 bg-rose-400/10 px-3 py-1.5 text-rose-200">
                        Sign out everywhere (incl. MCP)
                      </span>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Interactive Chapter Bar with Progress Indicator */}
          <div className="grid grid-cols-2 border-t border-white/[0.08] bg-white/[0.02] sm:grid-cols-5">
            {CHAPTERS.map((c, i) => {
              const Icon = c.icon;
              const active = i === index;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setIndex(i);
                    setPlaying(false);
                  }}
                  className={`relative flex flex-col items-start gap-1 px-3.5 py-3 text-left transition ${
                    active ? 'bg-white/[0.04] text-text' : 'text-muted hover:bg-white/[0.02] hover:text-text'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px]">
                    <Icon size={12} className={active ? 'text-accent' : 'text-muted'} />
                    {c.num} · {c.label}
                  </span>
                  <span className="line-clamp-1 text-[10.5px] text-muted">{c.caption}</span>
                  {active && playing && !reduceMotion && (
                    <motion.span
                      key={`${c.id}-${index}`}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: CHAPTER_DURATION_MS / 1000, ease: 'linear' }}
                      style={{ transformOrigin: 'left' }}
                      className="absolute bottom-0 left-0 right-0 h-[2px] bg-accent"
                    />
                  )}
                  {active && (!playing || reduceMotion) && (
                    <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-accent/70" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
