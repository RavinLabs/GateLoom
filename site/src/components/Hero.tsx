import { ArrowRight, ShieldCheck, Sparkles, Workflow } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LatestBundleButton } from './ReleaseDownloads';
import { GitHubStars } from './GitHubStars';

export function Hero() {
  return (
    <section className="relative isolate overflow-hidden border-b border-white/[.06]">
      <div className="hero-glow pointer-events-none absolute inset-0 -z-10" />
      <LoomMotion />
      <div className="container grid min-h-[650px] items-center gap-14 py-20 lg:grid-cols-[.92fr_1.08fr] lg:py-24">
        <div className="max-w-2xl">
          <div className="reveal inline-flex flex-wrap items-center gap-2 rounded-full border border-white/10 bg-black/40 px-3 py-1.5 text-xs text-muted backdrop-blur">
            <span className="relative mr-1 flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-50" /><span className="relative inline-flex h-2 w-2 rounded-full bg-green-400" /></span>
            Open-source CI/CD security · built by RavinLabs
          </div>

          <h1 className="reveal reveal-delay-1 mt-7 text-5xl font-semibold leading-[1.04] tracking-[-.055em] text-text sm:text-6xl xl:text-7xl">
            The risk hides <span className="text-accent">between files.</span>
          </h1>
          <p className="reveal reveal-delay-2 mt-6 max-w-xl text-lg leading-8 text-muted">
            GateLoom connects GitHub Actions, Dockerfiles and Compose so a secret, permission or unsafe build step can be traced across the pipeline that uses it.
          </p>

          <div className="reveal reveal-delay-3 mt-8 flex flex-wrap items-center gap-3">
            <LatestBundleButton className="px-5 py-3" />
            <Link to="/architecture" className="btn btn-ghost px-5 py-3">See how it works <ArrowRight size={16} /></Link>
          </div>
          <div className="reveal reveal-delay-3 mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-faint">
            <span>MIT licensed</span><span className="text-white/20">·</span>
            <span>No API key required for deterministic scans</span><span className="text-white/20">·</span>
            <GitHubStars />
          </div>
        </div>

        <RiskPreview />
      </div>
    </section>
  );
}

function LoomMotion() {
  return (
    <div className="loom-art pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
      <svg className="loom-mark" viewBox="0 0 512 512" fill="none">
        <path className="loom-frame" d="M256 44 456 256 256 468 56 256 256 44Z" />
        <path className="loom-thread loom-thread-blue" d="M92 174c86 0 83 164 164 164h164" />
        <path className="loom-thread loom-thread-cyan" d="M92 338c86 0 83-164 164-164h164" />
        <circle className="loom-node" cx="256" cy="256" r="37" />
        <path className="loom-check" d="m241 257 11 11 21-23" />
      </svg>
    </div>
  );
}

function RiskPreview() {
  return (
    <div className="reveal reveal-delay-2 relative mx-auto w-full max-w-[650px]">
      <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-sky-400/[.06] blur-3xl" />
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0b0c0f]/95 shadow-2xl shadow-black/60">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-accent/20 bg-accent/10 text-accent"><Workflow size={17} /></span>
            <div><p className="text-sm font-medium">Cross-file risk chain</p><p className="font-mono text-[11px] text-faint">illustrative analysis</p></div>
          </div>
          <span className="rounded-full border border-red-400/20 bg-red-400/10 px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider text-red-300">CF-001 · CRITICAL</span>
        </div>

        <div className="p-5 sm:p-6">
          <p className="mb-5 text-sm text-muted">A workflow value is passed into a Docker build argument and then persisted in the image configuration.</p>
          <div className="relative grid gap-3 sm:grid-cols-[1fr_42px_1fr] sm:items-stretch">
            <CodeNode path=".github/workflows/build.yml" title="Workflow" lines={['docker build \\', '--build-arg TOKEN=…']} tone="blue" />
            <div className="flex items-center justify-center text-accent">
              <span className="hidden h-px w-full border-t border-dashed border-accent/50 sm:block" />
              <ArrowRight className="h-4 w-4 sm:absolute" />
            </div>
            <CodeNode path="Dockerfile" title="Image build" lines={['ARG TOKEN', 'ENV TOKEN=$TOKEN']} tone="amber" />
          </div>

          <div className="mt-5 rounded-xl border border-white/10 bg-white/[.025] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-medium"><ShieldCheck size={16} className="text-green-400" /> Patch verification</div>
              <span className="rounded-full border border-green-400/20 bg-green-400/10 px-2.5 py-1 font-mono text-[10px] text-green-300">RULE CLEARED · NO NEW RULES</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 font-mono text-[10px] text-faint">
              <span className="rounded bg-white/5 px-2 py-1">parse again</span>
              <span className="rounded bg-white/5 px-2 py-1">re-scan</span>
              <span className="rounded bg-white/5 px-2 py-1">write audit receipt</span>
            </div>
          </div>
        </div>
        <div className="flex items-center justify-between border-t border-white/10 bg-white/[.025] px-5 py-3 text-[11px] text-faint">
          <span>Deterministic rules decide findings</span><span className="flex items-center gap-1.5 text-muted"><Sparkles size={12} className="text-accent" /> AI advice is optional</span>
        </div>
      </div>
      <p className="mt-3 text-center text-[11px] text-faint">Illustrative example. Verification checks configuration rules; it does not prove runtime correctness.</p>
    </div>
  );
}

function CodeNode({ path, title, lines, tone }: { path: string; title: string; lines: string[]; tone: 'blue' | 'amber' }) {
  const color = tone === 'blue' ? 'text-sky-300' : 'text-amber-300';
  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[#101114]">
      <div className="border-b border-white/[.07] px-3 py-2"><p className={`text-[10px] font-semibold uppercase tracking-wider ${color}`}>{title}</p><p className="mt-0.5 truncate font-mono text-[10px] text-faint">{path}</p></div>
      <pre className="overflow-x-auto px-3 py-3 font-mono text-[11px] leading-6 text-muted"><code>{lines.map((line) => <span className="block" key={line}>{line}</span>)}</code></pre>
    </div>
  );
}
