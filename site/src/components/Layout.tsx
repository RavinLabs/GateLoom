import { useEffect, useRef, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Topbar } from './Topbar';
import { Footer } from './Footer';

/**
 * Shell shared by every page: sticky topbar, scroll-reveal observer, and
 * framer-motion route transitions. Scroll restoration keeps the user at the
 * top of each new page.
 */
export function Layout() {
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const observerRef = useRef<IntersectionObserver | null>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setRevealed((prev) => {
              const next = new Set(prev);
              next.add(entry.target.id);
              return next;
            });
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -10% 0px' },
    );
    observerRef.current = observer;
    return () => observer.disconnect();
  }, []);

  const observe = (el: HTMLElement | null, id: string) => {
    if (!el || revealed.has(id)) return;
    observerRef.current?.observe(el);
  };

  // Scroll to top on route change
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-black text-text selection:bg-accent selection:text-black">
      <Topbar />

      <main className="flex-1" id="content">
        <AnimatePresence mode="wait">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.45, ease: 'circOut' }}
            className="relative min-h-[calc(100vh-4rem)]"
          >
            <Outlet context={{ observe, revealed, setRevealed }} />
          </motion.div>
        </AnimatePresence>
      </main>

      <Footer />
    </div>
  );
}
