import { ArrowUpRight, Check, Github, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { repoUrl } from '../lib/github';

export function AboutPage() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-white/[.06] py-20 sm:py-28">
        <div className="hero-glow pointer-events-none absolute inset-0 -z-10" />
        <div className="container max-w-4xl">
          <span className="kicker">About the project</span>
          <h1 className="reveal mt-4 max-w-3xl text-5xl font-semibold leading-tight tracking-[-.045em] sm:text-6xl">Security work should leave a trail you can inspect.</h1>
          <p className="reveal reveal-delay-1 mt-6 max-w-2xl text-lg leading-8 text-muted">GateLoom is an open-source project developed under RavinLabs. It focuses on one practical problem: risks that cross the boundary between CI workflows and the containers they build.</p>
        </div>
      </section>

      <section className="section">
        <div className="container grid gap-5 md:grid-cols-2">
          <article className="reveal card border-white/10 p-7 sm:p-9">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-accent/20 bg-accent/10 text-accent"><ShieldCheck size={20} /></span>
            <h2 className="mt-5 text-2xl font-semibold">What we are building</h2>
            <p className="mt-3 text-sm leading-7 text-muted">A deterministic verification pipeline that connects workflow settings, Dockerfile instructions and Compose configuration; then explains findings with file evidence and records the work in a tamper-evident audit chain.</p>
          </article>
          <article className="reveal card border-white/10 p-7 sm:p-9">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-green-400/20 bg-green-400/10 text-green-300"><Check size={20} /></span>
            <h2 className="mt-5 text-2xl font-semibold">How we make claims</h2>
            <p className="mt-3 text-sm leading-7 text-muted">The repository is the source of truth. Rules decide findings. Optional model output is advisory. If a change needs an external digest or runtime evidence, GateLoom marks it for manual review instead of inventing certainty.</p>
          </article>
        </div>
      </section>

      <section className="section border-y border-white/[.06] bg-[#0c0d0f]">
        <div className="container grid items-center gap-10 lg:grid-cols-[1fr_auto]">
          <div>
            <span className="kicker">Project identity</span>
            <h2 className="mt-3 text-3xl font-semibold">Built by RavinLabs. Open to inspection and contribution.</h2>
            <p className="mt-4 max-w-2xl leading-7 text-muted">The public GitHub repository contains the implementation, release assets, issue tracker and project history. The site does not invent a separate company or team story; project ownership and contributions are visible there.</p>
          </div>
          <a className="btn btn-primary" href={repoUrl} target="_blank" rel="noopener noreferrer"><Github size={16} /> View RavinLabs / GateLoom <ArrowUpRight size={15} /></a>
        </div>
      </section>

      <section className="section">
        <div className="container text-center">
          <h2 className="text-3xl font-semibold">Want to see the engineering decisions?</h2>
          <p className="mx-auto mt-3 max-w-xl leading-7 text-muted">Read how parsing, rule evaluation, patch verification, model advice and audit receipts fit together.</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3"><Link className="btn btn-primary" to="/architecture">Architecture</Link><Link className="btn btn-ghost" to="/docs">Documentation</Link></div>
        </div>
      </section>
    </>
  );
}
