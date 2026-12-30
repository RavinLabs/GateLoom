import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Code2,
  Eye,
  Github,
  Scale,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { GitHubStars } from '../components/GitHubStars';
import { repoUrl } from '../lib/github';

const PRINCIPLES = [
  {
    icon: ShieldCheck,
    tone: 'text-accent border-accent/25 bg-accent/10',
    title: 'Rules decide',
    text: 'Deterministic parsing and rule evaluation own pass/fail, line citations, and patch verification.',
  },
  {
    icon: Eye,
    tone: 'text-violet-300 border-violet-400/25 bg-violet-400/10',
    title: 'Evidence first',
    text: 'Every finding points back to exact file paths and line spans so you can challenge or verify it directly.',
  },
  {
    icon: Scale,
    tone: 'text-amber border-amber/25 bg-amber/10',
    title: 'Honest limits',
    text: 'Unknown external SHAs, digests, and runtime decisions stay in manual review instead of guessed certainty.',
  },
  {
    icon: Code2,
    tone: 'text-text border-white/15 bg-white/[0.06]',
    title: 'Open by default',
    text: 'Apache-2.0 licensed source, public issue history, and inspectable rules with zero hidden scanning service.',
  },
];

const FACTS = [
  { value: 'CF-001–008', label: 'Cross-file chains' },
  { value: '47 / 26', label: 'Composer / MCP tools' },
  { value: '60 files', label: 'Adaptive full-tree scan' },
  { value: 'SHA-256', label: 'Hash-chained receipts' },
];

export function AboutPage() {
  return (
    <>
      <section className="page-hero">
        <div className="container-site grid items-center gap-12 lg:grid-cols-[1.08fr_0.92fr]">
          <div>
            <span className="kicker">About the project</span>
            <h1 className="mt-4 max-w-2xl text-4xl font-semibold leading-[1.05] tracking-[-0.045em] text-text sm:text-6xl">
              Security work should leave a trail you can inspect.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-muted sm:text-lg sm:leading-8">
              GateLoom is an open-source project developed under RavinLabs. It focuses on one practical problem: risks that cross the boundary between CI workflows and the containers they build.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                className="btn btn-primary"
                href={repoUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Github size={16} /> View on GitHub <ArrowUpRight size={15} />
              </a>
              <Link className="btn btn-ghost" to="/architecture">
                Explore architecture <ArrowRight size={15} />
              </Link>
              <GitHubStars />
            </div>
          </div>

          <div className="glass-nav relative overflow-hidden rounded-2xl p-6 sm:p-8">
            <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
              <div className="flex items-center gap-3">
                <img src="/logo.svg" alt="" width="44" height="44" className="rounded-2xl" />
                <div>
                  <p className="text-lg font-semibold tracking-tight text-text">GateLoom</p>
                  <p className="font-mono text-[11px] text-faint">RavinLabs / GateLoom</p>
                </div>
              </div>
              <span className="badge badge-accent">Open Source</span>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              {FACTS.map(({ value, label }) => (
                <div
                  key={label}
                  className="rounded-xl border border-white/[0.08] bg-bg/45 p-4 backdrop-blur-md"
                >
                  <p className="font-mono text-lg font-semibold text-accent">{value}</p>
                  <p className="mt-1 text-xs text-muted">{label}</p>
                </div>
              ))}
            </div>

            <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-accent/20 bg-accent/[0.06] px-4 py-3 text-xs text-muted">
              <Check size={15} className="shrink-0 text-accent" />
              <span>Static parsing only: repository code is never executed.</span>
            </div>
          </div>
        </div>
      </section>

      <section className="section-band">
        <div className="container-site">
          <div className="section-header">
            <span className="kicker">How we build</span>
            <h2>Four principles behind every check.</h2>
            <p>
              The repository is the source of truth. Optional AI output is advisory, and unknowns are surfaced instead of hidden.
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {PRINCIPLES.map(({ icon: Icon, tone, title, text }, index) => (
              <article
                key={title}
                className={`reveal card flex h-full flex-col ${index ? `reveal-delay-${Math.min(index, 3)}` : ''}`}
              >
                <span className={`mb-5 grid h-10 w-10 place-items-center rounded-xl border ${tone}`}>
                  <Icon size={19} />
                </span>
                <h3 className="text-base font-semibold text-text">{title}</h3>
                <p className="mt-2.5 text-sm leading-6 text-muted">{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="pb-20 pt-2">
        <div className="container-site">
          <div className="reveal glass-nav grid items-center gap-8 rounded-2xl p-7 sm:p-10 lg:grid-cols-[1fr_auto]">
            <div>
              <span className="kicker">Project identity</span>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
                Built by RavinLabs. Open to inspection and contribution.
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-muted sm:text-base">
                The public GitHub repository contains the implementation, release assets, issue tracker, and full history. No invented team story: ownership and contributions live directly in the repo.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <a
                className="btn btn-primary"
                href={repoUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Github size={16} /> View repo <ArrowUpRight size={15} />
              </a>
              <Link className="btn btn-ghost" to="/docs">
                <Terminal size={15} /> Read docs
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
