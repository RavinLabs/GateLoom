import { Link, useOutletContext } from 'react-router-dom';
import { Download, Github, Terminal, Code, ArrowRight, Star } from 'lucide-react';
import { releasesUrl, repoUrl, sponsorsUrl } from '../lib/github';

interface LayoutContext {
  observe: (el: HTMLElement | null, id: string) => void;
  revealed: Set<string>;
  setRevealed: (v: Set<string>) => void;
}

const observe = (delay: number) => (el: HTMLElement | null) => {
  const ctx = useOutletContext<LayoutContext>();
  if (ctx) ctx.observe(el, `dl-${delay}`);
};

export function DownloadPage() {
  return (
    <div className="space-y-16">
      <section className="pt-24 pb-16 px-4">
        <div className="container max-w-3xl mx-auto text-center">
          <span className="reveal reveal-delay-1 inline-flex items-center gap-2 px-3 py-1 rounded-full border border-white/10 bg-black/30 text-xs font-bold text-accent uppercase tracking-wider">
            <Download size={14} /> Downloads
          </span>
          <h1 className="reveal reveal-delay-2 text-4xl md:text-5xl font-bold text-text leading-tight mt-4 mb-6">
            Get Gateloom
          </h1>
          <p className="reveal reveal-delay-3 text-lg text-muted leading-relaxed max-w-xl mx-auto">
            All builds link directly to GitHub Releases. MIT-licensed, free to
            use, no signup required.
          </p>
        </div>
      </section>

      <section className="section" id="downloads">
        <div className="container">
          <div className="grid grid-1 md:grid-2 gap-6">
            {[
              {
                title: 'Gateloom CLI + TUI',
                subtitle: 'Terminal scan tool — Linux, Windows, macOS',
                icon: <Terminal size={24} className="text-accent" />,
                href: `${releasesUrl}/latest`,
                external: true,
                platforms: ['Linux', 'Windows', 'macOS'],
                cmd: 'node dist/src/cli/index.js scan <path|url>',
              },
              {
                title: 'Gateloom Desktop',
                subtitle: 'Electron app — AppImage · .dmg · .exe',
                icon: <Code size={24} className="text-amber-400" />,
                href: `${releasesUrl}/latest`,
                external: true,
                platforms: ['Linux', 'Windows', 'macOS'],
              },
              {
                title: 'Source code',
                subtitle: 'MIT-licensed repository on GitHub',
                icon: <Github size={24} className="text-text" />,
                href: repoUrl,
                external: true,
                platforms: ['Git'],
              },
            ].map((card, i) => (
              <div key={card.title} ref={observe(i + 1)} className="reveal card p-8 hover:border-accent/50">
                <div className="flex items-center gap-4 mb-6">{card.icon}</div>
                <h3 className="text-xl font-bold text-text mb-1">{card.title}</h3>
                <p className="text-sm text-muted mb-4">{card.subtitle}</p>
                <div className="flex gap-2 mb-6">
                  {card.platforms.map((p) => (
                    <span key={p} className="text-xs font-mono text-faint bg-white/5 border border-white/10 px-2 py-1 rounded">
                      {p}
                    </span>
                  ))}
                </div>

                {card.cmd ? (
                  <div className="p-3 rounded bg-black/30 border border-white/10 font-mono text-xs text-faint mb-6 break-all">
                    {card.cmd}
                  </div>
                ) : null}
                <a
                  href={card.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary w-full flex items-center justify-center gap-2"
                >
                  Download <ArrowRight size={18} />
                </a>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section bg-black/20" id="install">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Install from source</span>
            <h2>Build GateLoom yourself</h2>
            <p>One Node codebase. No Docker required to run the tests.</p>
          </div>

          <div className="grid grid-2 gap-8">
            <div className="reveal reveal-delay-1 card p-6">
              <h4 className="font-bold text-text mb-3">Server + CLI + TUI</h4>
              <div className="p-4 rounded-lg border border-white/10 bg-black/30 font-mono text-sm text-text mb-4">
                git clone https://github.com/RavinLabs/GateLoom.git<br />
                cd GateLoom/server<br />
                npm install<br />
                npm test
              </div>
              <p className="text-sm text-muted mb-4">Runs all 160 server tests, then gives you the CLI/TUI.</p>
              <div className="p-4 rounded-lg border border-white/10 bg-black/30 font-mono text-sm text-text">
                node dist/src/cli/index.js scan https://github.com/RavinLabs/GateLoom
              </div>
            </div>

            <div className="reveal reveal-delay-2 card p-6">
              <h4 className="font-bold text-text mb-3">Electron Desktop</h4>
              <div className="p-4 rounded-lg border border-white/10 bg-black/30 font-mono text-sm text-text mb-4">
                cd desktop<br />
                npm install<br />
                npm start
              </div>
              <p className="text-sm text-muted mb-4">Launches a standalone GateLoom window with embedded server + tray.</p>
              <p className="text-xs text-faint">
                Unsigned cross-OS packaging: Linux (.deb, .rpm, .AppImage),
                Windows (.exe NSIS + portable), macOS (.dmg, .zip).
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="verify">
        <div className="container max-w-3xl mx-auto text-center">
          <div className="reveal card p-10 md:p-16 text-center">
            <h2 className="text-3xl font-bold text-text mb-4">Verify your first repo</h2>
            <p className="text-muted mb-8 leading-relaxed">
              Scan any public GitHub repo in seconds. Get exact line citations,
              cross-file risk chains, a verified patch, and a SHA-256 audit
              receipt.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <a href={`${releasesUrl}/latest`} target="_blank" rel="noopener noreferrer" className="btn btn-primary px-8 py-3">
                Download from GitHub <Download size={18} className="ml-1" />
              </a>
              <Link to="/architecture" className="btn btn-ghost px-8 py-3">
                Learn the architecture
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="section bg-black/20" id="sponsor">
        <div className="container max-w-3xl mx-auto text-center">
          <div className="reveal card p-10 md:p-16 text-center relative overflow-hidden">
            <div className="absolute inset-0 -z-10 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHBhdGggZmlsbD0iI2ZmZiIgZmlsbC1vcGFjaXR5PSIwLjAzIiBkPSJNMCAwdjQwaDQwVjB6TTQwIDQwSDBoLTQweiIvPjwvc3ZnPg==')] opacity-10" />
            <div className="flex items-center justify-center gap-2 mb-4">
              <Star size={20} className="text-amber-400 animate-pulse" />
              <span className="text-xs font-bold uppercase tracking-wider text-faint">Sponsor the project</span>
            </div>
            <h2 className="text-2xl font-bold text-text mb-3">Keep GateLoom open</h2>
            <p className="text-muted mb-6">GateLoom is MIT-licensed and free. Sponsor on GitHub to fund CI/CD time, releases, and research.</p>
            <a
              href={sponsorsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-outline px-8 py-3 flex items-center justify-center gap-2"
            >
              <Star size={18} /> Sponsor on GitHub
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
