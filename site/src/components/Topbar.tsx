import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, Github, Download } from 'lucide-react';
import { GitHubStars } from './GitHubStars';

const NAV: { href: string; label: string }[] = [
  { href: '/', label: 'Home' },
  { href: '/architecture', label: 'Architecture' },
  { href: '/features', label: 'Features' },
  { href: '/faq', label: 'FAQ' },
  { href: '/docs', label: 'Docs' },
];

export function Topbar() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const active = (href: string) => location.pathname === href || (href !== '/' && location.pathname.startsWith(href));

  return (
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-white/10 bg-black/40 backdrop-blur-md" style={{ backdropFilter: 'blur(12px)' }}>
      <div className="container flex items-center justify-between h-16 px-4">
        <a className="skip-link text-accent font-bold px-3 py-2 underline" href="#content">
          Skip to content
        </a>

        <Link
          to="/"
          className="flex items-center gap-2"
          aria-label="Gateloom home"
        >
          <img src="/logo.svg" alt="" width="32" height="32" className="flex-shrink-0 drop-shadow-lg" />
          <span className="font-bold text-xl tracking-tight text-text">Gateloom</span>
        </Link>

        <nav className="hidden md:flex items-center gap-8 text-sm font-medium">
          {NAV.map((item) => (
            <Link
              key={item.href}
              to={item.href}
              className={`text-sm font-medium transition-colors ${
                active(item.href)
                  ? 'text-accent'
                  : 'text-muted hover:text-text'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="hidden sm:inline-flex items-center gap-2 btn btn-outline btn-sm"
          >
            <Download size={16} /> Download
          </Link>
          <button
            onClick={() => setOpen(true)}
            className="md:hidden p-2 text-muted hover:text-text transition-colors rounded"
            aria-label="Open menu"
            aria-expanded={open}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile drawer */}
      {open && (
        <div
          className="fixed inset-0 z-40 flex flex-col"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation"
          onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
        >
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div className="relative z-10 w-full max-w-xs bg-panel border border-white/10 shadow-lg flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-white/10">
              <span className="font-bold text-lg">Menu</span>
              <button onClick={() => setOpen(false)} className="p-1 text-muted hover:text-text" aria-label="Close menu">
                <X size={20} />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-2">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  to={item.href}
                  onClick={() => setOpen(false)}
                  className={`block px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
                    active(item.href)
                      ? 'bg-white/5 text-accent border border-white/10'
                      : 'text-muted hover:text-text hover:bg-white/5'
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <div className="p-4 border-t border-white/10">
              <div className="mb-3 flex items-center gap-2 text-xs font-mono text-muted">
                <Github size={14} className="text-muted" />
                <a href={repoUrl()} target="_blank" rel="noopener noreferrer" className="hover:text-accent transition-colors">
                  GitHub repo
                </a>
              </div>
              <GitHubStars className="w-full" />
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

function repoUrl() {
  return 'https://github.com/RavinLabs/GateLoom';
}
