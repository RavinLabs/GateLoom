import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowUp } from 'lucide-react';
import { Outlet, useLocation } from 'react-router-dom';
import { AmbientBackdrop } from './AmbientBackdrop';
import { Footer } from './Footer';
import { Topbar } from './Topbar';

const PAGE_META: Record<string, { title: string; description: string }> = {
  '/': {
    title: 'GateLoom | Trace risk across CI and containers',
    description:
      'Universal cross-file security scanner for 8 configuration categories: CI/CD, containers, Kubernetes, IaC/Terraform, serverless, supply chain, secrets hygiene, and governance. In-memory, zero cloning.',
  },
  '/features': {
    title: 'Features | GateLoom',
    description:
      'Explore GateLoom cross-file risk correlation, deterministic rules, patch verification, audit receipts, CLI, desktop, web and MCP interfaces.',
  },
  '/architecture': {
    title: 'Architecture | GateLoom',
    description:
      'See how GateLoom parses configuration, correlates cross-file risk, rechecks patches and records a hash-chained audit trail.',
  },
  '/docs': {
    title: 'Documentation | GateLoom',
    description:
      'Get started with GateLoom and open the project architecture, scanner rules, CLI, MCP, deployment and security documentation.',
  },
  '/pricing': {
    title: 'Pricing | GateLoom',
    description:
      'Simple, affordable GateLoom pricing: free forever offline and low-cost cloud plans for sync, webhooks, and teams.',
  },
  '/download': {
    title: 'Download GateLoom',
    description:
      'Download the latest GateLoom CLI and web bundle or source archive directly from the current GitHub release.',
  },
  '/faq': {
    title: 'FAQ | GateLoom',
    description:
      'Answers about GateLoom scanning scope, model use, patch verification, repository access, privacy and installation.',
  },
  '/about': {
    title: 'About | GateLoom',
    description:
      'Learn about GateLoom, an open-source universal cross-file DevSecOps & cloud-native configuration verifier from RavinLabs.',
  },
};

/** Shared site shell: sticky navigation, metadata, reveal-once motion, progress bar and footer. */
export function Layout() {
  const { pathname } = useLocation();
  const reduceMotion = useReducedMotion();
  const [scrollProgress, setScrollProgress] = useState(0);
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    const revealItems = document.querySelectorAll<HTMLElement>('.reveal');

    if (reduceMotion || !('IntersectionObserver' in window)) {
      revealItems.forEach((item) => item.classList.add('visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -4% 0px' },
    );

    revealItems.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, [pathname, reduceMotion]);

  useEffect(() => {
    const route = pathname.replace(/\/+$/, '') || '/';
    const meta = PAGE_META[route] ?? {
      title: 'Page not found | GateLoom',
      description: 'The requested GateLoom page could not be found.',
    };
    document.title = meta.title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', meta.description);
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', meta.title);
    document.querySelector('meta[property="og:description"]')?.setAttribute('content', meta.description);
  }, [pathname]);

  useEffect(() => {
    const updateScrollState = () => {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      const progress = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
      setScrollProgress(progress);
      setShowScrollTop(window.scrollY > 520);
    };
    updateScrollState();
    window.addEventListener('scroll', updateScrollState, { passive: true });
    window.addEventListener('resize', updateScrollState);
    return () => {
      window.removeEventListener('scroll', updateScrollState);
      window.removeEventListener('resize', updateScrollState);
    };
  }, [pathname]);

  return (
    <div className="site-shell flex min-h-screen flex-col text-text">
      <AmbientBackdrop />
      <a className="skip-link" href="#content">Skip to content</a>
      <div
        className="scroll-progress"
        role="progressbar"
        aria-label="Page reading progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(scrollProgress * 100)}
        style={{ transform: `scaleX(${scrollProgress})` }}
      />
      <Topbar />
      <main className="flex-1" id="content">
        <motion.div
          key={pathname}
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="min-h-[65vh]"
        >
          <Outlet />
        </motion.div>
      </main>
      <Footer />
      <AnimatePresence>
        {showScrollTop && (
          <motion.button
            type="button"
            className="scroll-top"
            aria-label="Scroll to top"
            title="Scroll to top"
            initial={reduceMotion ? false : { opacity: 0, y: 8, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: 8, scale: 0.92 }}
            transition={{ duration: reduceMotion ? 0 : 0.18 }}
            onClick={() => window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' })}
          >
            <ArrowUp size={18} aria-hidden="true" />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
