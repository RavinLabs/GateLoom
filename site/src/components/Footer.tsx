import { ArrowUpRight, Heart, Shield } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { GitHubStars } from './GitHubStars';
import { issuesUrl, latestReleaseUrl, repoUrl, sponsorsUrl } from '../lib/github';

const productLinks = [
  { label: 'Features', href: '/features' },
  { label: 'Architecture', href: '/architecture' },
  { label: 'Documentation', href: '/docs' },
  { label: 'FAQ', href: '/faq' },
];

export function Footer() {
  return (
    <footer className="border-t border-white/10 bg-[#080809]">
      <div className="container py-12 md:py-16">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Link to="/" className="mb-4 inline-flex items-center gap-2.5">
              <img src="/logo.svg" alt="" width="28" height="28" />
              <span className="text-lg font-semibold tracking-tight">GateLoom</span>
            </Link>
            <p className="max-w-xs text-sm leading-7 text-muted">
              Connect CI workflows to the containers they build. Inspect the chain, verify the patch, keep the receipt.
            </p>
            <GitHubStars className="mt-5" />
          </div>

          <FooterColumn title="Explore">
            {productLinks.map((item) => <li key={item.href}><Link className="footer-link" to={item.href}>{item.label}</Link></li>)}
            <li><Link className="footer-link" to="/about">About RavinLabs</Link></li>
          </FooterColumn>

          <FooterColumn title="Project">
            <li><a className="footer-link" href={repoUrl} target="_blank" rel="noopener noreferrer">Source code <ArrowUpRight size={13} /></a></li>
            <li><a className="footer-link" href={latestReleaseUrl} target="_blank" rel="noopener noreferrer">Latest release <ArrowUpRight size={13} /></a></li>
            <li><a className="footer-link" href={issuesUrl} target="_blank" rel="noopener noreferrer">Issues & feedback <ArrowUpRight size={13} /></a></li>
            <li><a className="footer-link" href={sponsorsUrl} target="_blank" rel="noopener noreferrer">Sponsor the project <Heart size={13} /></a></li>
          </FooterColumn>

          <FooterColumn title="Trust & license">
            <li><a className="footer-link" href={`${repoUrl}/blob/main/LICENSE`} target="_blank" rel="noopener noreferrer">MIT license <ArrowUpRight size={13} /></a></li>
            <li><a className="footer-link" href={`${repoUrl}/blob/main/SECURITY.md`} target="_blank" rel="noopener noreferrer">Security policy <Shield size={13} /></a></li>
            <li><a className="footer-link" href={`${repoUrl}/blob/main/CONTRIBUTING.md`} target="_blank" rel="noopener noreferrer">Contributing <ArrowUpRight size={13} /></a></li>
          </FooterColumn>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-faint sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} RavinLabs · GateLoom is open source under MIT.</span>
          <span className="font-mono">Deterministic findings · advisory AI · inspectable source</span>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="mb-4 text-xs font-semibold uppercase tracking-[.15em] text-faint">{title}</h2>
      <ul className="grid gap-3 text-sm">{children}</ul>
    </div>
  );
}
