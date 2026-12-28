import { Link, useOutletContext } from 'react-router-dom';
import { Layers, ShieldCheck, Github, ArrowRight, Terminal, Code, Play, Zap } from 'lucide-react';

interface LayoutContext {
  observe: (el: HTMLElement | null, id: string) => void;
  revealed: Set<string>;
  setRevealed: (v: Set<string>) => void;
}

const observe = (delay: number) => (el: HTMLElement | null) => {
  const ctx = useOutletContext<LayoutContext>();
  if (ctx) ctx.observe(el, `arch-${delay}`);
};

export function ArchitecturePage() {
  return (
    <div className="space-y-16">
      {/* Hero banner for the page */}
      <section className="pt-24 pb-16 px-4">
        <div className="container max-w-3xl mx-auto text-center">
          <span className="reveal reveal-delay-1 inline-flex items-center gap-2 px-3 py-1 rounded-full border border-white/10 bg-black/30 text-xs font-bold text-accent uppercase tracking-wider">
            <Layers size={14} /> System architecture
          </span>
          <h1 className="reveal reveal-delay-2 text-4xl md:text-5xl font-bold text-text leading-tight mt-4 mb-6">
            How GateLoom verifies <br />
            cross-file risk
          </h1>
          <p className="reveal reveal-delay-3 text-lg text-muted leading-relaxed max-w-xl mx-auto">
            One deterministic engine. LLM advises only — parsers and rules are
            always the source of truth. Every stage is logged into a SHA-256
            hash-chained audit trail.
          </p>
        </div>
      </section>

      {/* Design principle */}
      <section className="section pt-0" id="design-principle">
        <div className="container">
          <div className="grid grid-2 items-center gap-10">
            <div>
              <div className="reveal reveal-delay-1 badge badge-accent mb-4 inline-block">Design principle</div>
              <h2 className="text-3xl font-bold text-text mb-4">Deterministic engine, LLM advises</h2>
              <p className="text-muted leading-relaxed mb-6">
                GateLoom never lets an LLM decide what is secure. Static parsers
                and deterministic rules own validity, pass/fail, and line
                citations. The LLM only explains, prioritizes, and drafts
                minimal patches — and every suggestion is re-verified before
                it reaches you.
              </p>
              <ul className="space-y-3 text-sm text-muted">
                <li className="flex items-center gap-3">
                  <Code size={16} className="text-accent flex-shrink-0" />
                  <span>Span-aware YAML parsing with exact line numbers — never guessed offsets.</span>
                </li>
                <li className="flex items-center gap-3">
                  <ShieldCheck size={16} className="text-green-400 flex-shrink-0" />
                  <span>Deterministic context exceptions (e.g. `CTX-LOCAL-DEV`) — LLM cannot suppress findings.</span>
                </li>
                <li className="flex items-center gap-3">
                  <Zap size={16} className="text-amber-400 flex-shrink-0" />
                  <span>Bounded 2-attempt patch verify loop: re-parse, re-scan, prove zero regressions.</span>
                </li>
              </ul>
              <div className="mt-8 p-4 rounded-lg border border-white/10 bg-black/20">
                <p className="text-sm text-muted">
                  <strong>Verification proves:</strong> syntax valid + targeted
                  rule cleared + no new configured rule triggered.<br />
                  <span className="text-faint block mt-1">It does <em>not</em> prove the application still runs.</span>
                </p>
              </div>
            </div>

            <div className="reveal reveal-delay-2 relative">
              <div className="aspect-square rounded-xl border border-white/10 bg-black/40 overflow-hidden flex items-center justify-center">
                <img
                  src="/architecture.svg"
                  alt="GateLoom cross-file verification pipeline"
                  className="w-full h-full object-contain p-4"
                  loading="lazy"
                />
                <div className="absolute bottom-4 left-4 right-4 p-4 bg-black/80 backdrop-blur rounded-lg border border-white/10">
                  <div className="flex items-center gap-2">
                    <Github size={16} className="text-accent" />
                    <span className="text-sm font-medium text-text">Architecture diagram</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pipeline stages */}
      <section className="section bg-black/20" id="pipeline">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Agent pipeline</span>
            <h2>One request, six verified stages</h2>
            <p>Every stage is a registered tool emitting typed step events into the audit log.</p>
          </div>

          <div className="grid grid-3 gap-6">
            {[
              {
                num: '01',
                title: 'Supervisor',
                desc: 'Receives the scan request (web, CLI, TUI, MCP) and fans out parallel scanner subagents (≤3 at once).',
                icon: <Play size={18} />,
              },
              {
                num: '02',
                title: 'Scanner',
                desc: 'Parses workflows, Dockerfile, and Compose with exact AST spans. Runs deterministic rules per file.',
                icon: <Code size={18} />,
              },
              {
                num: '03',
                title: 'Correlator (pre-patch)',
                desc: 'Joins cross-file constraints into risk chains (CF-001 – CF-003) before any patch is proposed.',
                icon: <Zap size={18} />,
              },
              {
                num: '04',
                title: 'Patcher',
                desc: 'Drafts minimal unified-diff patches per file in a frozen-context 2-attempt verify loop.',
                icon: <Terminal size={18} />,
              },
              {
                num: '05',
                title: 'Advisor (LLM)',
                desc: 'Advisory only: explains risk, prioritizes chains, proposes patches. Call logged with prompt hash + model.',
                icon: <ShieldCheck size={18} />,
              },
              {
                num: '06',
                title: 'Graph + Audit',
                desc: 'Builds the blast-radius graph and seals every step in a SHA-256 hash-chained receipt.',
                icon: <Layers size={18} />,
              },
            ].map((stage, i) => (
              <div
                key={stage.title}
                ref={observe(i + 1)}
                className={`reveal card p-6 hover:border-accent/50 transition-all`}
              >
                <div className="flex items-center gap-3 mb-5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-black/40 text-accent font-bold text-xs">
                    {stage.num}
                  </span>
                  <h3 className="font-bold text-text">{stage.title}</h3>
                </div>
                <div>{stage.icon}</div>
                <p className="mt-4 text-sm text-muted leading-relaxed">{stage.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Surfaces */}
      <section className="section" id="surfaces">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Surfaces</span>
            <h2>One engine, every surface</h2>
            <p>Same pipeline, different interface. Choose how you work.</p>
          </div>

          <div className="grid grid-3 gap-6">
            {[
              {
                title: 'Web dashboard',
                icon: <Github size={20} />,
                desc: 'React + React Flow dashboard: Overview, Composer, Findings, Blast-Radius Graph, Diff, Audit, History, Settings.',
                link: '/features',
                label: 'Features',
              },
              {
                title: 'CLI + TUI',
                icon: <Terminal size={20} />,
                desc: '`gateloom scan/history/show/export/apply/undo/doctor/serve` plus a full-screen chat TUI with mouse support.',
                link: '/docs',
                label: 'Docs',
              },
              {
                title: 'Desktop app',
                icon: <Code size={20} />,
                desc: 'Electron shell bundling server + web UI with system tray and unsigned cross-OS installers.',
                link: 'https://github.com/RavinLabs/GateLoom/releases/latest',
                label: 'Download',
                external: true,
              },
            ].map((surf, i) => (
              <div
                key={surf.title}
                ref={observe(i + 10)}
                className={`reveal card p-6 hover:border-accent/50`}
              >
                <div className="flex items-center gap-3 mb-5">{surf.icon}</div>
                <h3 className="font-bold text-text mb-2">{surf.title}</h3>
                <p className="text-sm text-muted leading-relaxed mb-4">{surf.desc}</p>
                {surf.external ? (
                  <a
                    href={surf.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-sm font-medium text-accent hover:underline"
                  >
                    {surf.label}
                    <ArrowRight size={14} className="text-faint" />
                  </a>
                ) : (
                  <Link
                    to={surf.link}
                    className="inline-flex items-center gap-2 text-sm font-medium text-accent hover:underline"
                  >
                    {surf.label}
                    <ArrowRight size={14} className="text-faint" />
                  </Link>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Rules catalog */}
      <section className="section bg-black/20" id="rules">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Rule catalog</span>
            <h2>Deterministic security rules</h2>
            <p>Curated, documented, high-signal OWASP/CIS-aligned rules — never misrepresented as full enterprise SAST.</p>
          </div>

          <div className="grid grid-3 gap-4">
            {[
              { group: 'Workflows', color: 'text-accent', rules: ['GH-001 permissions', 'GH-002 write-all', 'GH-003 pull_request_target', 'GH-004 script injection', 'GH-005 unpinned actions', 'GH-006 secret build-args'] },
              { group: 'Dockerfile', color: 'text-cyan-400', rules: ['DF-001 root user', 'DF-002 unpinned base', 'DF-003 secret ARG/ENV', 'DF-004 ADD remote URL', 'DF-005 missing HEALTHCHECK', 'DF-006 chmod 777'] },
              { group: 'Compose', color: 'text-green-400', rules: ['DC-001 privileged', 'DC-002 docker.sock', 'DC-003 hardcoded secrets', 'DC-004 public DB ports', 'DC-005 unpinned images', 'DC-006 no-new-privileges'] },
            ].map((group) => (
              <div key={group.group} className="reveal card p-5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-faint mb-3">{group.group}</h4>
                <ul className="space-y-2 text-xs text-muted font-mono leading-relaxed">
                  {group.rules.map((rule) => (
                    <li key={rule} className="flex items-start gap-2">
                      <span className={`mt-0.5 w-1.5 h-1.5 rounded-full ${group.color === 'text-accent' ? 'bg-accent' : group.color === 'text-cyan-400' ? 'bg-cyan-400' : 'bg-green-400'} flex-shrink-0`} />
                      <span className={group.color}>{rule}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="mt-6 text-xs text-faint max-w-xl mx-auto text-center">
            Full rule IDs and severities live in server/src/scanner/README.md —
            the source of truth is always the code.
          </p>
        </div>
      </section>

      {/* CTA */}
      <section className="section" id="try-it">
        <div className="container max-w-2xl mx-auto text-center">
          <div className="reveal card p-10 md:p-16 text-center">
            <h2 className="text-3xl font-bold text-text mb-4">Try the architecture yourself</h2>
            <p className="text-muted mb-8 leading-relaxed">
              Scan any public GitHub repo in seconds — no signup, no API key,
              zero setup. Get a verified patch and a SHA-256 audit receipt.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link to="/download" className="btn btn-primary px-8 py-3">
                Download Gateloom
              </Link>
              <a href="https://github.com/RavinLabs/GateLoom" target="_blank" rel="noopener noreferrer" className="btn btn-ghost px-8 py-3">
                Open on GitHub
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
