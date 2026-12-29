import { AlertTriangle, Check, Link2, Radar, X } from 'lucide-react';

/** Unique main-page animated radar + "isolated vs correlated" infographic. */
export function CrossFileRadar() {
  return (
    <section className="section-band" id="radar">
      <div className="container-site">
        <div className="section-header">
          <span className="kicker">
            <Radar size={14} /> Live correlation view
          </span>
          <h2>Two small warnings can become one critical leak.</h2>
          <p>
            Single-file linters inspect each file in a vacuum. GateLoom sweeps across file boundaries to expose the linked chain.
          </p>
        </div>

        <div className="reveal grid items-stretch gap-5 lg:grid-cols-[0.95fr_1.05fr]">
          {/* Animated concentric radar SVG */}
          <div className="glass-nav relative flex flex-col items-center justify-center overflow-hidden rounded-2xl p-6">
            <div className="mb-3 flex w-full items-center justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-faint">
              <span>Boundary sweep</span>
              <span className="inline-flex items-center gap-1.5 text-accent">
                <span className="hero-status-dot h-1.5 w-1.5 rounded-full bg-accent" />
                Active
              </span>
            </div>

            <svg
              viewBox="0 0 340 340"
              className="h-auto w-full max-w-[330px]"
              role="img"
              aria-label="Animated radar sweeping across CI/CD, container, Kubernetes, IaC, serverless, supply chain, secrets hygiene, and governance categories"
              fill="none"
            >
              <defs>
                <radialGradient id="cr-sweep-grad" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#34d399" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#34d399" stopOpacity="0" />
                </radialGradient>
                <linearGradient id="cr-cone" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#34d399" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#34d399" stopOpacity="0" />
                </linearGradient>
              </defs>

              <circle cx="170" cy="170" r="144" fill="url(#cr-sweep-grad)" />
              <circle cx="170" cy="170" r="140" stroke="rgba(255,255,255,0.09)" strokeDasharray="4 8" />
              <circle cx="170" cy="170" r="98" stroke="rgba(167,139,250,0.22)" />
              <circle cx="170" cy="170" r="56" stroke="rgba(52,211,153,0.3)" />

              {/* Crosshair axes */}
              <line x1="24" y1="170" x2="316" y2="170" stroke="rgba(255,255,255,0.06)" />
              <line x1="170" y1="24" x2="170" y2="316" stroke="rgba(255,255,255,0.06)" />

              {/* Ring labels */}
              <g fill="#6b7788" fontFamily="JetBrains Mono, monospace" fontSize="8.5" fontWeight="600" letterSpacing="1">
                <text x="170" y="42" textAnchor="middle">CLOUD / IAC / K8S</text>
                <text x="170" y="84" textAnchor="middle">CONTAINERS / APPS</text>
                <text x="170" y="126" textAnchor="middle">CI/CD / SECRETS</text>
              </g>

              {/* Rotating sweep wedge */}
              <g className="radar-sweep-arm">
                <path d="M 170 170 L 170 30 A 140 140 0 0 1 286 92 Z" fill="url(#cr-cone)" />
                <line x1="170" y1="170" x2="170" y2="30" stroke="#34d399" strokeWidth="1.5" strokeOpacity="0.85" />
              </g>

              {/* Correlated risk chain vector */}
              <path
                d="M 134 128 L 222 104 L 258 214"
                stroke="#f87171"
                strokeWidth="1.6"
                strokeDasharray="4 4"
                strokeOpacity="0.8"
              />

              {/* Rule blips */}
              <g>
                <circle cx="134" cy="128" r="5" fill="#c4b5fd" />
                <text x="108" y="144" fill="#c4b5fd" fontFamily="JetBrains Mono, monospace" fontSize="9" fontWeight="700">GH-006</text>

                <circle cx="222" cy="104" r="5.5" fill="#f87171" className="ambient-node-pulse" />
                <text x="231" y="102" fill="#fca5a5" fontFamily="JetBrains Mono, monospace" fontSize="9" fontWeight="700">DF-003</text>

                <circle cx="258" cy="214" r="5" fill="#34d399" />
                <text x="220" y="232" fill="#6ee7b7" fontFamily="JetBrains Mono, monospace" fontSize="9" fontWeight="700">CF-001</text>

                <circle cx="96" cy="236" r="4" fill="#fbbf24" fillOpacity="0.85" />
                <text x="64" y="253" fill="#fbbf24" fontFamily="JetBrains Mono, monospace" fontSize="8.5">DC-004</text>
              </g>

              <circle cx="170" cy="170" r="7" fill="#0c121b" stroke="#34d399" strokeWidth="2" />
            </svg>
          </div>

          {/* Side-by-side visual contrast: Isolated vs Correlated */}
          <div className="grid gap-4">
            <article className="glass-surface flex flex-col justify-between rounded-2xl p-6">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-faint">
                    Without correlation
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-mono text-[10px] text-muted">
                    <X size={11} /> Missed chain
                  </span>
                </div>
                <h3 className="mt-3 text-lg font-semibold text-text">Isolated file warnings</h3>
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                  <div className="rounded-xl border border-white/[0.08] bg-bg/50 p-3 font-mono text-[11px]">
                    <p className="text-violet-300">release.yml</p>
                    <p className="mt-1 text-muted">Low: build-arg passed</p>
                  </div>
                  <div className="rounded-xl border border-white/[0.08] bg-bg/50 p-3 font-mono text-[11px]">
                    <p className="text-amber">Dockerfile</p>
                    <p className="mt-1 text-muted">Warn: ENV from ARG</p>
                  </div>
                </div>
              </div>
              <p className="mt-4 text-xs text-faint">Neither tool proves the real CI secret entered the image layer.</p>
            </article>

            <article className="glass-nav flex flex-col justify-between rounded-2xl border-accent/25 p-6">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-accent">
                    With GateLoom
                  </span>
                  <span className="badge border-red/30 bg-red/10 text-red">
                    <AlertTriangle size={11} /> CF-001 · CRITICAL
                  </span>
                </div>
                <h3 className="mt-3 text-lg font-semibold text-text">Joined cross-file proof</h3>
                <div className="mt-4 flex flex-wrap items-center gap-2 font-mono text-[11px]">
                  <span className="rounded-lg border border-violet-400/30 bg-violet-400/10 px-2.5 py-1.5 text-violet-300">
                    secrets.TOKEN
                  </span>
                  <Link2 size={13} className="text-red" />
                  <span className="rounded-lg border border-red/30 bg-red/10 px-2.5 py-1.5 text-red">
                    ARG TOKEN
                  </span>
                  <Link2 size={13} className="text-red" />
                  <span className="rounded-lg border border-red/30 bg-red/10 px-2.5 py-1.5 text-red">
                    ENV TOKEN
                  </span>
                </div>
              </div>
              <div className="mt-4 flex items-center gap-2 text-xs font-medium text-accent">
                <Check size={14} /> Exact file paths, line spans, and re-scanned patch
              </div>
            </article>
          </div>
        </div>
      </div>
    </section>
  );
}
