import { Link } from 'react-router-dom';
import { ArrowRight, Play, Zap, ShieldCheck, Terminal, Github } from 'lucide-react';
import { GitHubStars } from './GitHubStars';
import { repoUrl, releasesUrl } from '../lib/github';

export function Hero() {
  return (
    <section className="relative overflow-hidden" aria-labelledby="hero-heading">
      {/* Background glow */}
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(600px_600px_at_80%-20%,rgba(125,211,252,0.08),transparent_60%)]" />
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(500px_500px_at_20%-80%,rgba(74,222,128,0.06),transparent_60%)]" />

      <div className="container relative pt-32 pb-24 px-4">
        <div className="max-w-2xl mx-auto text-center">
          <div className="flex items-center justify-center gap-2 mb-6">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-black/40 text-accent text-xs font-bold">
              OSS
            </span>
            <GitHubStars className="text-xs px-3 py-1.5 rounded-full border border-white/10 bg-black/30" />
          </div>

          <h1 id="hero-heading" className="reveal text-4xl md:text-6xl font-bold text-text leading-tight mb-6">
            Cross-file CI/CD &amp; container<br />
            <span className="text-accent">risk correlation</span>, verified.
          </h1>
          <p className="reveal reveal-delay-1 text-lg text-muted leading-relaxed mb-10 max-w-lg mx-auto">
            GateLoom joins your GitHub Actions workflows, Dockerfiles and
            Compose files into one deterministic graph — finding compound risks
            single-file scanners miss, proposing verified patches, and sealing
            every result with a SHA-256 audit receipt.
          </p>

          <div className="reveal reveal-delay-2 flex flex-col sm:flex-row items-center justify-center gap-4 mb-12">
            <Link
              to="/download"
              className="btn btn-primary text-base px-8 py-3 flex items-center gap-2 group"
            >
              <ArrowRight size={18} />
              Download Gateloom
              <span className="group-hover:translate-x-1 transition-transform">→</span>
            </Link>
            <a
              href={releasesUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-ghost text-base px-8 py-3 flex items-center gap-2"
              title="GitHub releases"
            >
              <Github size={18} className="text-muted" />
              Releases on GitHub
            </a>
          </div>

          <div className="reveal reveal-delay-3 grid grid-cols-2 sm:grid-cols-4 gap-6 text-left">
            <div className="flex items-center gap-3 p-4 rounded-lg border border-white/10 bg-black/20">
              <Zap size={20} className="text-amber-400" />
              <div>
                <div className="text-xs text-faint uppercase tracking-wider">Deterministic</div>
                <div className="text-sm text-text">No guessing — parsed, not LLM-generated</div>
              </div>
            </div>
            <div className="flex items-center gap-3 p-4 rounded-lg border border-white/10 bg-black/20">
              <ShieldCheck size={20} className="text-green-400" />
              <div>
                <div className="text-xs text-faint uppercase tracking-wider">Verified patches</div>
                <div className="text-sm text-text">Re-parsed &amp; re-scanned to prove 0 regressions</div>
              </div>
            </div>
            <div className="flex items-center gap-3 p-4 rounded-lg border border-white/10 bg-black/20">
              <Terminal size={20} className="text-accent" />
              <div>
                <div className="text-xs text-faint uppercase tracking-wider">CLI + TUI + Desktop</div>
                <div className="text-sm text-text">One engine, every surface</div>
              </div>
            </div>
            <div className="flex items-center gap-3 p-4 rounded-lg border border-white/10 bg-black/20">
              <Play size={20} className="text-accent" />
              <div>
                <div className="text-xs text-faint uppercase tracking-wider">Zero signup</div>
                <div className="text-sm text-text">Paste any public repo and scan now</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function DownloadSection() {
  return (
    <section className="border-t border-white/10 bg-black/30">
      <div className="container py-20 px-4">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="text-3xl font-bold text-text mb-4">Get Gateloom in one click</h2>
          <p className="text-muted mb-10">Install the CLI/TUI or the Electron desktop app. All builds link directly to GitHub releases.</p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <a
              href={`${releasesUrl}/latest`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-outline flex flex-col items-center gap-3 p-6 group"
              title="Download latest release"
            >
              <DownloadIcon className="group-hover:text-accent transition-colors" />
              <span className="font-semibold text-text">Gateloom CLI + TUI</span>
              <span className="text-xs text-faint">Linux · Windows · macOS</span>
            </a>
            <a
              href={`${releasesUrl}/latest`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-outline flex flex-col items-center gap-3 p-6 group"
              title="Download desktop app"
            >
              <DesktopIcon className="group-hover:text-accent transition-colors" />
              <span className="font-semibold text-text">Electron Desktop</span>
              <span className="text-xs text-faint">AppImage · .dmg · .exe</span>
            </a>
            <a
              href={repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-outline flex flex-col items-center gap-3 p-6 group"
              title="Source on GitHub"
            >
              <Github size={28} className="group-hover:text-accent transition-colors" />
              <span className="font-semibold text-text">Source code</span>
              <span className="text-xs text-faint">MIT licensed</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

function DownloadIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
    </svg>
  );
}
function DesktopIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
    </svg>
  );
}
