/** Visual node-graph infographic showing inputs → deterministic core → outputs. */
export function ArchitectureInfographic() {
  return (
    <section className="section-band" id="infographic">
      <div className="container-site">
        <div className="section-header">
          <span className="kicker">Visual blueprint</span>
          <h2>How evidence flows through GateLoom.</h2>
          <p>Eight universal configuration categories converge in one in-memory deterministic engine. Optional AI stays strictly advisory on the side.</p>
        </div>

        <div className="reveal glass-surface overflow-hidden rounded-2xl p-4 sm:p-6">
          <svg
            viewBox="0 0 1120 440"
            className="h-auto w-full"
            role="img"
            aria-label="Infographic showing 8 universal configuration categories (CI/CD, containers, Kubernetes, IaC, serverless, supply chain, secrets hygiene, and governance) flowing into the GateLoom deterministic core and producing risk chains, verified patches and a SHA-256 audit receipt"
            fill="none"
          >
            <defs>
              <linearGradient id="ig-emerald" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#34d399" stopOpacity="0.15" />
                <stop offset="50%" stopColor="#34d399" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#6ee7b7" stopOpacity="0.15" />
              </linearGradient>
              <linearGradient id="ig-violet" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.15" />
                <stop offset="50%" stopColor="#a78bfa" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#c4b5fd" stopOpacity="0.15" />
              </linearGradient>
              <linearGradient id="ig-red" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#f87171" stopOpacity="0.15" />
                <stop offset="50%" stopColor="#f87171" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#fca5a5" stopOpacity="0.15" />
              </linearGradient>
              <radialGradient id="ig-core-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Column labels */}
            <g fill="#6b7788" fontFamily="JetBrains Mono, ui-monospace, monospace" fontSize="11" fontWeight="600" letterSpacing="1.6">
              <text x="138" y="34" textAnchor="middle">01 · INPUT FILES</text>
              <text x="560" y="34" textAnchor="middle">02 · DETERMINISTIC CORE</text>
              <text x="982" y="34" textAnchor="middle">03 · OUTPUTS</text>
            </g>

            {/* Static connector rails: Inputs -> Core */}
            <g stroke="rgba(255,255,255,0.1)" strokeWidth="1.5">
              <path d="M 248 112 C 330 112, 345 190, 446 190" />
              <path d="M 248 212 L 446 212" />
              <path d="M 248 312 C 330 312, 345 234, 446 234" />
            </g>
            {/* Static connector rails: Core -> Outputs */}
            <g stroke="rgba(255,255,255,0.1)" strokeWidth="1.5">
              <path d="M 674 190 C 775 190, 790 112, 872 112" />
              <path d="M 674 212 L 872 212" />
              <path d="M 674 234 C 775 234, 790 312, 872 312" />
            </g>

            {/* Animated signal pulses */}
            <path className="ig-pulse-in-1" d="M 248 112 C 330 112, 345 190, 446 190" stroke="url(#ig-violet)" strokeWidth="2.5" strokeLinecap="round" />
            <path className="ig-pulse-in-2" d="M 248 212 L 446 212" stroke="url(#ig-emerald)" strokeWidth="2.5" strokeLinecap="round" />
            <path className="ig-pulse-in-3" d="M 248 312 C 330 312, 345 234, 446 234" stroke="url(#ig-emerald)" strokeWidth="2.5" strokeLinecap="round" />
            <path className="ig-pulse-out-1" d="M 674 190 C 775 190, 790 112, 872 112" stroke="url(#ig-red)" strokeWidth="2.5" strokeLinecap="round" />
            <path className="ig-pulse-out-2" d="M 674 212 L 872 212" stroke="url(#ig-emerald)" strokeWidth="2.5" strokeLinecap="round" />
            <path className="ig-pulse-out-3" d="M 674 234 C 775 234, 790 312, 872 312" stroke="url(#ig-emerald)" strokeWidth="2.5" strokeLinecap="round" />

            {/* Side advisory LLM rail */}
            <path d="M 560 340 L 560 288" stroke="rgba(251,191,36,0.45)" strokeWidth="1.5" strokeDasharray="5 6" />
            <polygon points="560,282 555,291 565,291" fill="#fbbf24" fillOpacity="0.8" />

            {/* Left nodes: Source files */}
            <g>
              <rect x="28" y="76" width="220" height="72" rx="16" fill="rgba(16,22,34,0.85)" stroke="rgba(167,139,250,0.35)" strokeWidth="1.2" />
              <circle cx="58" cy="112" r="14" fill="rgba(167,139,250,0.14)" stroke="rgba(167,139,250,0.4)" />
              <text x="58" y="116" textAnchor="middle" fill="#c4b5fd" fontFamily="JetBrains Mono, monospace" fontSize="11" fontWeight="700">CI</text>
              <text x="84" y="108" fill="#eef2f7" fontSize="14" fontWeight="600">CI/CD &amp; Governance</text>
              <text x="84" y="128" fill="#9aa6b8" fontFamily="JetBrains Mono, monospace" fontSize="10.2">GH-* · CI-* · GOV-*</text>

              <rect x="28" y="176" width="220" height="72" rx="16" fill="rgba(16,22,34,0.85)" stroke="rgba(52,211,153,0.32)" strokeWidth="1.2" />
              <circle cx="58" cy="212" r="14" fill="rgba(52,211,153,0.14)" stroke="rgba(52,211,153,0.4)" />
              <text x="58" y="216" textAnchor="middle" fill="#6ee7b7" fontFamily="JetBrains Mono, monospace" fontSize="10.2" fontWeight="700">K8S</text>
              <text x="84" y="208" fill="#eef2f7" fontSize="14" fontWeight="600">Containers &amp; Cloud</text>
              <text x="84" y="228" fill="#9aa6b8" fontFamily="JetBrains Mono, monospace" fontSize="10.2">DF-* · DC-* · K8S-* · IAC-*</text>

              <rect x="28" y="276" width="220" height="72" rx="16" fill="rgba(16,22,34,0.85)" stroke="rgba(226,232,240,0.2)" strokeWidth="1.2" />
              <circle cx="58" cy="312" r="14" fill="rgba(226,232,240,0.08)" stroke="rgba(226,232,240,0.25)" />
              <text x="58" y="316" textAnchor="middle" fill="#e2e8f0" fontFamily="JetBrains Mono, monospace" fontSize="10" fontWeight="700">SEC</text>
              <text x="84" y="308" fill="#eef2f7" fontSize="14" fontWeight="600">Apps &amp; Hygiene</text>
              <text x="84" y="328" fill="#9aa6b8" fontFamily="JetBrains Mono, monospace" fontSize="10.2">SRV-* · PKG-* · SEC-*</text>
            </g>

            {/* Center hub: GateLoom Deterministic Core */}
            <g>
              <circle cx="560" cy="212" r="126" fill="url(#ig-core-glow)" />
              <rect x="446" y="142" width="228" height="140" rx="22" fill="rgba(13,19,29,0.92)" stroke="rgba(52,211,153,0.5)" strokeWidth="1.5" />
              <rect x="458" y="154" width="204" height="116" rx="15" fill="none" stroke="rgba(255,255,255,0.07)" strokeDasharray="4 6" />
              <text x="560" y="182" textAnchor="middle" fill="#34d399" fontFamily="JetBrains Mono, monospace" fontSize="10" fontWeight="700" letterSpacing="1.6">GATELOOM ENGINE</text>
              <text x="560" y="210" textAnchor="middle" fill="#eef2f7" fontSize="18" fontWeight="700">Cross-File Graph</text>
              <text x="560" y="232" textAnchor="middle" fill="#9aa6b8" fontFamily="JetBrains Mono, monospace" fontSize="11">YAML AST + line spans</text>
              <text x="560" y="252" textAnchor="middle" fill="#6ee7b7" fontFamily="JetBrains Mono, monospace" fontSize="10">0 code executed</text>
            </g>

            {/* Optional advisory LLM node */}
            <g>
              <rect x="424" y="340" width="272" height="62" rx="14" fill="rgba(30,24,10,0.6)" stroke="rgba(251,191,36,0.35)" strokeWidth="1.2" strokeDasharray="5 5" />
              <text x="560" y="366" textAnchor="middle" fill="#fbbf24" fontFamily="JetBrains Mono, monospace" fontSize="11" fontWeight="700">OPTIONAL LLM · ADVISORY ONLY</text>
              <text x="560" y="386" textAnchor="middle" fill="#cbd5e1" fontSize="11">Adds context · cannot alter rule results</text>
            </g>

            {/* Right nodes: Outputs */}
            <g>
              <rect x="872" y="76" width="220" height="72" rx="16" fill="rgba(16,22,34,0.85)" stroke="rgba(248,113,113,0.35)" strokeWidth="1.2" />
              <circle cx="902" cy="112" r="14" fill="rgba(248,113,113,0.14)" stroke="rgba(248,113,113,0.4)" />
              <text x="902" y="116" textAnchor="middle" fill="#fca5a5" fontFamily="JetBrains Mono, monospace" fontSize="10" fontWeight="700">CF</text>
              <text x="928" y="108" fill="#eef2f7" fontSize="14" fontWeight="600">Risk Chains</text>
              <text x="928" y="128" fill="#9aa6b8" fontFamily="JetBrains Mono, monospace" fontSize="11">CF-001 · CF-002 · CF-003</text>

              <rect x="872" y="176" width="220" height="72" rx="16" fill="rgba(16,22,34,0.85)" stroke="rgba(52,211,153,0.35)" strokeWidth="1.2" />
              <circle cx="902" cy="212" r="14" fill="rgba(52,211,153,0.14)" stroke="rgba(52,211,153,0.4)" />
              <text x="902" y="216" textAnchor="middle" fill="#6ee7b7" fontFamily="JetBrains Mono, monospace" fontSize="10" fontWeight="700">OK</text>
              <text x="928" y="208" fill="#eef2f7" fontSize="14" fontWeight="600">Verified Patch</text>
              <text x="928" y="228" fill="#9aa6b8" fontFamily="JetBrains Mono, monospace" fontSize="11">re-parsed · git diff</text>

              <rect x="872" y="276" width="220" height="72" rx="16" fill="rgba(16,22,34,0.85)" stroke="rgba(52,211,153,0.28)" strokeWidth="1.2" />
              <circle cx="902" cy="312" r="14" fill="rgba(52,211,153,0.1)" stroke="rgba(52,211,153,0.35)" />
              <text x="902" y="316" textAnchor="middle" fill="#6ee7b7" fontFamily="JetBrains Mono, monospace" fontSize="9" fontWeight="700">SHA</text>
              <text x="928" y="308" fill="#eef2f7" fontSize="14" fontWeight="600">Audit Receipt</text>
              <text x="928" y="328" fill="#9aa6b8" fontFamily="JetBrains Mono, monospace" fontSize="11">SHA-256 hash chain</text>
            </g>
          </svg>
        </div>
      </div>
    </section>
  );
}
