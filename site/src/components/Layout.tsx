import { useEffect } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Outlet, useLocation } from 'react-router-dom';
import { Footer } from './Footer';
import { Topbar } from './Topbar';

/** Shared site shell: navigation, accessible scroll reveals, page motion and footer. */
export function Layout() {
  const { pathname } = useLocation();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    const revealItems = document.querySelectorAll<HTMLElement>('.reveal');

    if (reduceMotion || !('IntersectionObserver' in window)) {
      revealItems.forEach((item) => item.classList.add('visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          entry.target.classList.toggle('visible', entry.isIntersecting);
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -7% 0px' },
    );

    revealItems.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, [pathname, reduceMotion]);

  return (
    <div className="site-shell min-h-screen flex flex-col bg-black text-text">
      <a className="skip-link" href="#content">Skip to content</a>
      <Topbar />
      <main className="flex-1" id="content">
        <motion.div
          key={pathname}
          initial={reduceMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.35, ease: 'easeOut' }}
          className="min-h-[65vh]"
        >
          <Outlet />
        </motion.div>
      </main>
      <Footer />
    </div>
  );
}
