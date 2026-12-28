import { useEffect, useState } from 'react';
import { Download, Github, Menu, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { GitHubStars } from './GitHubStars';
import { repoUrl } from '../lib/github';

const NAV = [
  { href: '/features', label: 'Features' },
  { href: '/architecture', label: 'Architecture' },
  { href: '/docs', label: 'Docs' },
  { href: '/faq', label: 'FAQ' },
  { href: '/about', label: 'About' },
];

export function Topbar() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const active = (href: string) => location.pathname === href || location.pathname.startsWith(`${href}/`);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [open]);

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#0a0a0b]/90 backdrop-blur-xl">
      <div className="container flex h-[68px] items-center justify-between gap-5">
        <Link to="/" className="flex shrink-0 items-center gap-2.5" aria-label="GateLoom home">
          <img src="/logo.svg" alt="" width="30" height="30" />
          <span className="text-[19px] font-semibold tracking-tight text-text">GateLoom</span>
          <span className="hidden rounded border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-faint sm:inline">OSS</span>
        </Link>

        <nav className="hidden items-center gap-6 lg:flex" aria-label="Main navigation">
          {NAV.map((item) => (
            <Link
              key={item.href}
              to={item.href}
              aria-current={active(item.href) ? 'page' : undefined}
              className={`text-sm transition-colors ${active(item.href) ? 'text-accent' : 'text-muted hover:text-text'}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2.5">
          <GitHubStars className="hidden xl:flex" />
          <a href={repoUrl} target="_blank" rel="noopener noreferrer" className="hidden h-10 w-10 items-center justify-center rounded-lg border border-white/10 text-muted transition hover:border-white/20 hover:text-text md:flex" aria-label="GateLoom source code on GitHub">
            <Github size={17} />
          </a>
          <Link to="/download" className="btn btn-primary hidden py-2.5 sm:inline-flex">
            <Download size={15} /> Get GateLoom
          </Link>
          <button
            type="button"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 text-muted lg:hidden"
            onClick={() => setOpen((value) => !value)}
            aria-label={open ? 'Close navigation' : 'Open navigation'}
            aria-expanded={open}
            aria-controls="mobile-navigation"
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {open && (
        <div id="mobile-navigation" className="mobile-nav-enter border-t border-white/10 bg-[#0a0a0b] p-4 lg:hidden">
          <nav className="container grid gap-1" aria-label="Mobile navigation">
            {NAV.map((item) => (
              <Link
                key={item.href}
                to={item.href}
                aria-current={active(item.href) ? 'page' : undefined}
                className={`rounded-lg px-4 py-3 text-sm ${active(item.href) ? 'bg-white/5 text-accent' : 'text-muted hover:bg-white/5 hover:text-text'}`}
              >
                {item.label}
              </Link>
            ))}
            <Link to="/download" className="btn btn-primary mt-2 w-full">
              <Download size={15} /> Download latest release
            </Link>
            <div className="mt-3 flex justify-center"><GitHubStars /></div>
          </nav>
        </div>
      )}
    </header>
  );
}
