import {
  ArrowRight,
  ArrowUpRight,
  Braces,
  CheckCheck,
  Layers3,
  ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ArchitectureInfographic } from '../components/ArchitectureInfographic';
import { BenchmarksSection } from '../components/BenchmarksSection';
import { PipelineDiagram } from '../components/PipelineDiagram';
import { repoUrl } from '../lib/github';
import { ARCHITECTURE_SURFACES, PIPELINE_STAGES, RULE_GROUPS } from './architectureData';

export function ArchitecturePage() {
  return (
    <>
      <section className="page-hero">
        <div className="page-hero-glow pointer-events-none absolute inset-0 -z-10" />
        <div className="container-site max-w-4xl">
          <span className="kicker">
            <Layers3 size={14} /> System architecture
          </span>
          <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-[1.06] tracking-[-0.045em] text-text sm:text-6xl">
            Deterministic checks. Connected evidence. Reviewable output.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-muted sm:text-lg sm:leading-8">
            One scan pipeline ingests configuration, correlates cross-file risk, verifies candidate changes and records what happened.
          </p>
        </div>
      </section>

      <section className="section-band" id="principles">
        <div className="container-site grid items-center gap-12 lg:grid-cols-[0.95fr_1.05fr]">
          <div>
            <span className="kicker">Design principle</span>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-text sm:text-4xl">
              Rules decide. Models advise.
            </h2>
            <p className="mt-4 text-base leading-7 text-muted">
              Parsers and deterministic rules own pass or fail, line citations and patch verification. Deterministic patchers produce candidate fixes. If a provider is configured, its model may add context to cross-file chain explanations only.
            </p>
            <ul className="mt-6 grid gap-3.5 text-sm leading-6 text-muted">
              <li className="flex gap-3">
                <Braces size={17} className="mt-1 shrink-0 text-accent" />
                <span>YAML line spans, JSON syntax validation, and line-aware rule locations across all 8 categories keep findings tied to source evidence.</span>
              </li>
              <li className="flex gap-3">
                <ShieldCheck size={17} className="mt-1 shrink-0 text-green" />
                <span>
                  End-to-end cryptography &amp; middleware hardening: <code>enc:v2:</code> per-tenant AAD <code>AES-256-GCM</code> payload encryption (<code>GATELOOM_DATA_KEY</code>), <code>scrypt2</code> (N=32768) + replay-safe RFC 6238 TOTP for Super Admin, SHA-256 hashed <code>HttpOnly</code> sessions, session-only BYOK LLM keys (never persisted in SQLite), tenant-scoped SSE, SSRF/CSRF guards, and <code>Cache-Control: no-store</code> Grade-A security headers.
                </span>
              </li>
              <li className="flex gap-3">
                <CheckCheck size={17} className="mt-1 shrink-0 text-amber" />
                <span>Unknown external SHAs, digests and architecture changes are sent to manual review.</span>
              </li>
              <li className="flex gap-3">
                <Layers3 size={17} className="mt-1 shrink-0 text-accent" />
                <span>
                  Single-container operational stack (no Redis/Postgres required): SQLite WAL + lightweight <code>summary_json</code> reads, <code>trust proxy</code>, tiered rate limits (<code>240/min</code> API &middot; <code>30/min</code> heavy scans), graceful <code>SIGTERM</code> draining, and Docker <code>/api/health</code> checks.
                </span>
              </li>
            </ul>
            <div className="mt-6 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono font-semibold uppercase tracking-[0.08em] text-text">
                  Local Loopback Overhead (127.0.0.1:8787)
                </span>
                <span className="text-faint">Server processing only; excludes network/TLS RTT</span>
              </div>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[360px] text-left font-mono text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-faint">
                      <th className="py-1.5 pr-3 font-medium">Endpoint</th>
                      <th className="py-1.5 pr-3 font-medium">HTTP</th>
                      <th className="py-1.5 pr-3 font-medium">TTFB</th>
                      <th className="py-1.5 pr-3 font-medium">Total</th>
                      <th className="py-1.5 font-medium">Size</th>
                    </tr>
                  </thead>
                  <tbody className="text-muted">
                    {[
                      ['/api/health', '200', '3.40 ms', '3.44 ms', '439 B'],
                      ['/api/auth/config', '200', '1.83 ms', '1.88 ms', '58 B'],
                      ['/api/composer/tools', '200', '1.52 ms', '1.56 ms', '4,060 B'],
                      ['/api/scans', '401', '1.26 ms', '1.32 ms', '57 B'],
                      ['/api/overview/stats', '401', '1.52 ms', '1.56 ms', '57 B'],
                      ['/api/browser/status', '200', '2.01 ms', '2.04 ms', '54 B'],
                      ['/ (SPA shell)', '200', '5.44 ms', '5.48 ms', '929 B'],
                    ].map(([ep, code, ttfb, total, size]) => (
                      <tr key={ep} className="border-b border-white/[0.04] last:border-0">
                        <td className="py-1.5 pr-3 text-text/90">{ep}</td>
                        <td className="py-1.5 pr-3">{code}</td>
                        <td className="py-1.5 pr-3 text-green">{ttfb}</td>
                        <td className="py-1.5 pr-3">{total}</td>
                        <td className="py-1.5">{size}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="mt-7 rounded-xl border border-amber/20 bg-amber/[0.05] px-5 py-4 text-sm leading-6 text-muted">
              <strong className="font-semibold text-text">Verification scope:</strong>{' '}
              syntax is valid, the targeted configured rule cleared and no new configured rule appeared. This does not prove that the application runs correctly or that the system is fully secure.
            </div>
          </div>

          <PipelineDiagram />
        </div>
      </section>

      <ArchitectureInfographic />

      <BenchmarksSection />

      <section className="section-band section-muted" id="pipeline">
        <div className="container-site">
          <div className="section-header">
            <span className="kicker">Scan lifecycle</span>
            <h2>Six stages from input to audit receipt.</h2>
            <p>
              The supervisor coordinates bounded subagents and registered tools. Each stage emits typed events for the run history.
            </p>
          </div>
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {PIPELINE_STAGES.map(([number, title, detail], index) => (
              <article
                key={number}
                className={`reveal card flex h-full flex-col ${index ? `reveal-delay-${Math.min(index, 3)}` : ''}`}
              >
                <span className="font-mono text-[11px] font-semibold tracking-[0.12em] text-accent">
                  STAGE {number}
                </span>
                <h3 className="mt-4 text-lg font-semibold text-text">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted">{detail}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section-band" id="rules">
        <div className="container-site">
          <div className="section-header">
            <span className="kicker">Configuration rule families</span>
            <h2>Built around the files that ship and deploy an app.</h2>
            <p>
              GateLoom combines static multi-file configuration analysis with TypeScript AST taint SAST, 6-lockfile OSV.dev CVE auditing, optional Trivy-backed container image scanning, and SSRF-safe runtime/CSPM probing — without executing untrusted repository code.
            </p>
          </div>
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
            {RULE_GROUPS.map(({ title, icon: Icon, tone, iconBg, items }, index) => (
              <article
                key={title}
                className={`reveal card flex h-full flex-col ${index ? `reveal-delay-${index}` : ''}`}
              >
                <div className="mb-5 flex items-center gap-3">
                  <span className={`grid h-10 w-10 place-items-center rounded-xl border ${iconBg}`}>
                    <Icon size={19} className={tone} />
                  </span>
                  <h3 className="text-base font-semibold text-text">{title}</h3>
                </div>
                <ul className="grid gap-3 text-sm leading-6 text-muted">
                  {items.map((item) => (
                    <li key={item} className="flex gap-3">
                      <span className={`mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-current ${tone}`} />
                      {item}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
          <p className="mt-6 text-center text-xs leading-6 text-faint">
            Rule IDs, severities and remediation hints live in{' '}
            <a
              className="text-accent underline-offset-4 hover:underline"
              href={`${repoUrl}/blob/main/server/src/scanner/README.md`}
              target="_blank"
              rel="noopener noreferrer"
            >
              the scanner documentation <ArrowUpRight className="inline" size={12} />
            </a>
            .
          </p>
        </div>
      </section>

      <section className="section-band section-muted" id="interfaces">
        <div className="container-site">
          <div className="section-header">
            <span className="kicker">One engine, four interfaces</span>
            <h2>Bring the pipeline to your workflow.</h2>
            <p>
              Run locally, use the desktop wrapper or deploy GateLoom yourself. The marketing site does not perform scans.
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {ARCHITECTURE_SURFACES.map(({ title, detail, icon: Icon, href }, index) => (
              <article
                key={title}
                className={`reveal card flex h-full flex-col ${index ? `reveal-delay-${Math.min(index, 3)}` : ''}`}
              >
                <span className="grid h-10 w-10 place-items-center rounded-xl border border-accent/20 bg-accent/10 text-accent">
                  <Icon size={18} />
                </span>
                <h3 className="mt-4 font-semibold text-text">{title}</h3>
                <p className="mt-2 flex-1 text-sm leading-6 text-muted">{detail}</p>
                <Link
                  to={href}
                  className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-accent transition hover:text-accent-strong"
                >
                  Learn more <ArrowRight size={14} />
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 sm:py-20">
        <div className="container-site">
          <div className="reveal glass-nav flex flex-col gap-5 rounded-2xl border-accent/25 bg-gradient-to-br from-accent/[0.1] via-transparent to-transparent p-7 sm:flex-row sm:items-center sm:justify-between sm:p-9">
            <div>
              <p className="kicker">Inspect the implementation</p>
              <h2 className="mt-2 text-2xl font-semibold text-text">
                Read the source or run a scan locally.
              </h2>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link className="btn btn-primary" to="/download">
                Get GateLoom <ArrowRight size={15} />
              </Link>
              <a
                className="btn btn-ghost"
                href={`${repoUrl}/blob/main/docs/ARCHITECTURE.md`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Full architecture doc <ArrowUpRight size={15} />
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
