import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Download, Github, LogIn, Menu, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { GitHubStars } from './GitHubStars';
import { repoUrl } from '../lib/github';

const NAV = [
  { href: '/features', label: 'Features' },
  { href: '/architecture', label: 'Architecture' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/docs', label: 'Docs' },
  { href: '/faq', label: 'FAQ' },
  { href: '/roadmap', label: 'Roadmap' },
  { href: '/about', label: 'About' },
];

export function Topbar() {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const reduceMotion = useReducedMotion();

  const active = (href: string) =>
    location.pathname === href || location.pathname.startsWith(`${href}/`);

  const activeHref = NAV.find((item) => active(item.href))?.href ?? null;
  const pillTarget = hovered ?? activeHref;

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [open]);

  return (
    <header className="sticky top-0 z-50 px-3 pt-3 sm:px-5">
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.4, ease: [0.16, 1, 0.3, 1] }}
        className={`glass-nav mx-auto w-full max-w-[1180px] rounded-2xl transition-all duration-300 ${
          scrolled ? 'border-white/[0.16] shadow-[0_22px_56px_rgba(0,0,0,0.58)]' : ''
        }`}
      >
        <div className="flex h-[60px] items-center justify-between gap-4 px-3.5 sm:px-5">
          <Link to="/" className="flex shrink-0 items-center gap-2.5" aria-label="GateLoom home">
            <img src="/logo.svg" alt="" width="30" height="30" className="rounded-xl" />
            <span className="text-[17px] font-semibold tracking-tight text-text">GateLoom</span>
            <span className="hidden rounded-lg border border-white/[0.12] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted/80 sm:inline">
              OSS
            </span>
          </Link>

          <nav
            className="hidden items-center gap-0.5 rounded-xl border border-white/[0.07] bg-white/[0.025] p-1 lg:flex"
            aria-label="Main navigation"
            onMouseLeave={() => setHovered(null)}
          >
            {NAV.map((item) => {
              const isHighlighted = pillTarget === item.href;
              const isActive = active(item.href);
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  onMouseEnter={() => setHovered(item.href)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative rounded-lg px-3.5 py-1.5 text-[13px] font-medium transition-colors duration-200 ${
                    isActive ? 'text-accent' : isHighlighted ? 'text-text' : 'text-muted'
                  }`}
                >
                  {isHighlighted && (
                    <motion.span
                      layoutId="nav-glass-pill"
                      transition={
                        reduceMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 420, damping: 32, mass: 0.7 }
                      }
                      className={`absolute inset-0 -z-10 rounded-lg ${
                        isActive && !hovered
                          ? 'border border-accent/25 bg-accent/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                          : 'glass-pill'
                      }`}
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <GitHubStars className="hidden rounded-xl xl:inline-flex" />
            <a
              href={repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden h-9 w-9 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.04] text-muted backdrop-blur-md transition hover:border-white/[0.22] hover:bg-white/[0.09] hover:text-text md:flex"
              aria-label="GateLoom source code on GitHub"
            >
              <Github size={16} />
            </a>
            <a
              href={(() => {
                const base = ((import.meta as unknown as { env?: { VITE_APP_URL?: string } }).env?.VITE_APP_URL)?.replace(/\/$/, '');
                return base ? `${base}/app?auth=login` : '/app?auth=login';
              })()}
              className="hidden h-9 items-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.04] px-3.5 text-[13px] font-medium text-text backdrop-blur-md transition hover:border-accent/40 hover:bg-accent/[0.1] sm:inline-flex"
            >
              <LogIn size={14} />
              <span>Sign in</span>
            </a>
            <Link
              to="/download"
              className="btn btn-primary hidden rounded-xl px-4 py-2 text-[13px] sm:inline-flex"
            >
              <Download size={14} /> Get GateLoom
            </Link>
            <button
              type="button"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.04] text-muted backdrop-blur-md transition hover:border-white/[0.22] hover:bg-white/[0.09] hover:text-text lg:hidden"
              onClick={() => setOpen((value) => !value)}
              aria-label={open ? 'Close navigation' : 'Open navigation'}
              aria-expanded={open}
              aria-controls="mobile-navigation"
            >
              {open ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              id="mobile-navigation"
              initial={reduceMotion ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={reduceMotion ? undefined : { opacity: 0, height: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden border-t border-white/[0.08] lg:hidden"
            >
              <nav className="grid gap-1 p-3" aria-label="Mobile navigation">
                {NAV.map((item) => (
                  <Link
                    key={item.href}
                    to={item.href}
                    aria-current={active(item.href) ? 'page' : undefined}
                    className={`rounded-xl px-4 py-2.5 text-sm font-medium transition-colors ${
                      active(item.href)
                        ? 'border border-accent/25 bg-accent/[0.12] text-accent'
                        : 'text-muted hover:bg-white/[0.06] hover:text-text'
                    }`}
                  >
                    {item.label}
                  </Link>
                ))}
                <Link to="/download" className="btn btn-primary mt-2 w-full rounded-xl">
                  <Download size={15} /> Download latest release
                </Link>
                <div className="mt-2.5 flex justify-center">
                  <GitHubStars className="rounded-xl" />
                </div>
              </nav>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </header>
  );
}
