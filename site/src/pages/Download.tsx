import { ArrowRight, ArrowUpRight, Check, Github, Terminal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ReleaseDownloads } from '../components/ReleaseDownloads';
import { latestReleaseUrl, repoUrl } from '../lib/github';

export function DownloadPage() {
  return (
    <>
      <section className="page-hero">
        <div className="page-hero-glow pointer-events-none absolute inset-0 -z-10" />
        <div className="container-site max-w-4xl">
          <span className="kicker">
            <Terminal size={14} /> Download GateLoom
          </span>
          <h1 className="mt-4 text-4xl font-semibold tracking-[-0.045em] text-text sm:text-6xl">
            Get the right build for your machine.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-muted sm:text-lg sm:leading-8">
            Automatically detects your OS and architecture to recommend the best installer for Linux (<code>.deb</code>, <code>.rpm</code>, <code>.AppImage</code>), Windows (<code>.exe</code>), and macOS (<code>.dmg</code>, <code>.zip</code>) — with every published build available below.
          </p>
        </div>
      </section>

      <section className="section-band">
        <div className="container-site max-w-5xl">
          <ReleaseDownloads />
          <p className="mt-5 text-xs leading-6 text-faint">
            Release files are hosted by GitHub. Verify downloads against the SHA-256 checksum file included with the release where available.
          </p>
          <div className="surface-panel mt-8 grid gap-4 p-6 sm:grid-cols-2 sm:p-7">
            <div>
              <h3 className="text-sm font-semibold text-text">Built-in Desktop Auto-Updater</h3>
              <p className="mt-1.5 text-xs leading-6 text-muted">
                Every packaged release (<code>.exe</code>, <code>.deb</code>, <code>.rpm</code>, <code>.AppImage</code>, <code>.dmg</code>) checks GitHub Releases automatically, verifies <code>SHA256SUMS-desktop.txt</code>, reuses cached temp downloads, and updates via the TitleBar icon or <strong className="text-text">Settings → Updates</strong> with native OS permission prompts.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-text">Terminal &amp; TUI Updates</h3>
              <p className="mt-1.5 text-xs leading-6 text-muted">
                Run <code>/update</code> inside the interactive TUI or <code>gateloom update</code> from your shell to download with a live progress bar, verify SHA-256, and launch the native installer.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="section-band section-muted">
        <div className="container-site">
          <div className="section-header">
            <span className="kicker">Build from source</span>
            <h2>Run the CLI without a packaged installer.</h2>
            <p>GateLoom uses Node.js 22. The CLI compiles the server before it runs.</p>
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <article className="surface-panel p-6 sm:p-8">
              <h3 className="flex items-center gap-2 text-lg font-semibold text-text">
                <Terminal size={18} className="text-accent" /> CLI + TUI
              </h3>
              <pre className="mt-5 overflow-x-auto rounded-xl border border-white/[0.07] bg-bg/80 p-4 font-mono text-xs leading-7 text-text/90">
                <code>
                  {'git clone https://github.com/RavinLabs/GateLoom.git\ncd GateLoom/server\nnpm ci\nnpm run gate -- scan https://github.com/owner/repo'}
                </code>
              </pre>
              <p className="mt-4 text-xs leading-6 text-faint">
                Replace the sample URL with a public repository. For private repositories, SaaS and Web mode use the gateloom-security GitHub App (OAuth + 1-hour installation tokens, zero PATs); offline CLI/Desktop mode can optionally use your local git or gh CLI credentials.
              </p>
            </article>
            <article className="surface-panel p-6 sm:p-8">
              <h3 className="flex items-center gap-2 text-lg font-semibold text-text">
                <Github size={18} className="text-accent" /> Desktop from source
              </h3>
              <pre className="mt-5 overflow-x-auto rounded-xl border border-white/[0.07] bg-bg/80 p-4 font-mono text-xs leading-7 text-text/90">
                <code>
                  {'git clone https://github.com/RavinLabs/GateLoom.git\ncd GateLoom\nnpm --prefix server ci\nnpm --prefix web ci\nnpm --prefix desktop ci\nnpm --prefix desktop run prepare:app\nnpm --prefix desktop start'}
                </code>
              </pre>
              <p className="mt-4 text-xs leading-6 text-faint">
                The desktop app includes a <strong className="font-medium text-text">GitHub | Local</strong> sliding toggle below the logo (locked to Local when offline; Browser/VPS stays GitHub App–only). Release installers are built separately and appear only when attached to a GitHub release.
              </p>
            </article>
          </div>
        </div>
      </section>

      <section className="section-band">
        <div className="container-site grid gap-5 md:grid-cols-3">
          <InfoCard
            title="No key for core checks"
            text="Deterministic parsing and configured rules run without an LLM provider key."
          />
          <InfoCard
            title="Review before applying"
            text="A verified patch has a defined rule-check scope. Review the diff and test your application before deployment."
          />
          <InfoCard
            title="Source and release notes"
            text="Inspect the code, release history, licensing and issues in the public repository."
          />
        </div>
      </section>

      <section className="pb-20 pt-2">
        <div className="container-site">
          <div className="reveal glass-nav flex flex-col gap-5 rounded-2xl p-7 sm:flex-row sm:items-center sm:justify-between sm:p-9">
            <div>
              <h2 className="text-2xl font-semibold text-text">Need a different install path?</h2>
              <p className="mt-2 text-sm text-muted">
                Read the setup notes or open the current release page directly.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/docs" className="btn btn-ghost">
                Setup docs <ArrowRight size={15} />
              </Link>
              <a
                className="btn btn-outline"
                href={latestReleaseUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                GitHub Releases <ArrowUpRight size={15} />
              </a>
              <a
                className="btn btn-outline"
                href={`${repoUrl}/blob/main/LICENSE`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Apache-2.0 license <Check size={14} />
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function InfoCard({ title, text }: { title: string; text: string }) {
  return (
    <article className="reveal card">
      <h3 className="font-semibold text-text">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-muted">{text}</p>
    </article>
  );
}
