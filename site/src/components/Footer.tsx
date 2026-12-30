import { ArrowUpRight, Shield } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { GitHubStars } from './GitHubStars';
import { issuesUrl, latestReleaseUrl, repoUrl } from '../lib/github';
import { useLatestVersion } from '../lib/useLatestVersion';

const productLinks = [
  { label: 'Features', href: '/features' },
  { label: 'Architecture', href: '/architecture' },
  { label: 'Pricing', href: '/pricing' },
  { label: 'Documentation', href: '/docs' },
  { label: 'Download', href: '/download' },
  { label: 'FAQ', href: '/faq' },
  { label: 'Roadmap', href: '/roadmap' },
];

export function Footer() {
  const latestVersion = useLatestVersion();
  return (
    <footer className="overflow-hidden px-3 pt-4 sm:px-5">
      <div className="glass-nav mx-auto w-full max-w-[1180px] rounded-2xl px-6 py-12 sm:px-8 md:py-14">
        <div className="grid gap-10 md:grid-cols-[1.45fr_1fr_1fr_1fr]">
          <div>
            <Link to="/" className="mb-4 inline-flex items-center gap-2.5">
              <img src="/logo.svg" alt="" width="28" height="28" className="rounded-lg" />
              <span className="text-lg font-semibold tracking-tight text-text">GateLoom</span>
            </Link>
            <p className="max-w-xs text-sm leading-6 text-muted">
              Connect CI workflows to the containers they build. Inspect the chain, verify the patch, keep the receipt.
            </p>
            <GitHubStars className="mt-5" />
          </div>

          <FooterColumn title="Explore">
            {productLinks.map((item) => (
              <li key={item.href}>
                <Link className="footer-link" to={item.href}>{item.label}</Link>
              </li>
            ))}
            <li><Link className="footer-link" to="/about">About RavinLabs</Link></li>
          </FooterColumn>

          <FooterColumn title="Project">
            <li><a className="footer-link" href={repoUrl} target="_blank" rel="noopener noreferrer">Source code <ArrowUpRight size={13} /></a></li>
            <li>
              <a className="footer-link" href={latestReleaseUrl} target="_blank" rel="noopener noreferrer">
                Latest release{latestVersion ? ` (${latestVersion})` : ''} <ArrowUpRight size={13} />
              </a>
            </li>
            <li><a className="footer-link" href={issuesUrl} target="_blank" rel="noopener noreferrer">Issues & feedback <ArrowUpRight size={13} /></a></li>
            <li><a className="footer-link" href={`${repoUrl}/blob/main/CONTRIBUTING.md`} target="_blank" rel="noopener noreferrer">Contribute <ArrowUpRight size={13} /></a></li>
          </FooterColumn>

          <FooterColumn title="Trust & license">
            <li><a className="footer-link" href={`${repoUrl}/blob/main/LICENSE`} target="_blank" rel="noopener noreferrer">Apache-2.0 license <ArrowUpRight size={13} /></a></li>
            <li><a className="footer-link" href={`${repoUrl}/blob/main/SECURITY.md`} target="_blank" rel="noopener noreferrer">Security policy <Shield size={13} /></a></li>
            <li><a className="footer-link" href={`${repoUrl}/blob/main/CONTRIBUTING.md`} target="_blank" rel="noopener noreferrer">Contributing <ArrowUpRight size={13} /></a></li>
          </FooterColumn>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/[0.07] pt-6 text-xs text-faint sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} RavinLabs · GateLoom is open source under Apache-2.0.</span>
          <span className="font-mono">Deterministic findings · advisory AI · inspectable source</span>
        </div>
      </div>

      <div className="footer-wordmark-wrap" aria-hidden="true">
        <span className="footer-wordmark">GateLoom</span>
      </div>
    </footer>
  );
}

function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="mb-4 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-faint">
        {title}
      </h2>
      <ul className="grid gap-2.5 text-sm">{children}</ul>
    </div>
  );
}
