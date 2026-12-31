import { useEffect, useState } from 'react';

interface TipState {
  text: string;
  x: number;
  y: number;
}

/**
 * Replaces every sharp native OS `title="..."` tooltip across the entire app
 * with a sleek, rounded-square floating tooltip clamped inside the viewport.
 */
export function GlobalTooltip() {
  const [tip, setTip] = useState<TipState | null>(null);

  useEffect(() => {
    let showTimer: ReturnType<typeof setTimeout> | null = null;
    let activeEl: HTMLElement | null = null;
    let lastX = 0;
    let lastY = 0;

    const clearTimer = () => {
      if (showTimer) {
        clearTimeout(showTimer);
        showTimer = null;
      }
    };

    const restore = () => {
      clearTimer();
      setTip(null);
      if (activeEl) {
        const saved = activeEl.getAttribute('data-gl-tip');
        if (saved && !activeEl.hasAttribute('title')) {
          activeEl.setAttribute('title', saved);
        }
        activeEl.removeAttribute('data-gl-tip');
        activeEl = null;
      }
    };

    const onOver = (e: MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest?.('[title],[data-gl-tip]') as HTMLElement | null;
      if (!target) {
        restore();
        return;
      }
      if (target === activeEl) return;
      restore();
      const text = target.getAttribute('title') || target.getAttribute('data-gl-tip') || '';
      if (!text.trim()) return;
      // Suppress native sharp browser/OS tooltip immediately
      target.setAttribute('data-gl-tip', text);
      target.removeAttribute('title');
      activeEl = target;
      lastX = e.clientX;
      lastY = e.clientY;
      showTimer = setTimeout(() => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const x = Math.min(Math.max(12, lastX + 12), vw - 260);
        const y = lastY + 28 > vh - 40 ? Math.max(12, lastY - 38) : lastY + 18;
        setTip({ text, x, y });
      }, 240);
    };

    const onMove = (e: MouseEvent) => {
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onOut = (e: MouseEvent) => {
      if (!activeEl) return;
      const related = e.relatedTarget as Node | null;
      if (related && activeEl.contains(related)) return;
      restore();
    };

    document.addEventListener('mouseover', onOver, true);
    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('mouseout', onOut, true);
    document.addEventListener('mousedown', restore, true);
    document.addEventListener('keydown', restore, true);
    document.addEventListener('scroll', restore, true);
    return () => {
      restore();
      document.removeEventListener('mouseover', onOver, true);
      document.removeEventListener('mousemove', onMove, true);
      document.removeEventListener('mouseout', onOut, true);
      document.removeEventListener('mousedown', restore, true);
      document.removeEventListener('keydown', restore, true);
      document.removeEventListener('scroll', restore, true);
    };
  }, []);

  if (!tip) return null;
  return (
    <div
      role="tooltip"
      style={{
        position: 'fixed',
        left: tip.x,
        top: tip.y,
        zIndex: 9999,
        maxWidth: 280,
        padding: '6px 10px',
        borderRadius: 9,
        background: '#171c24',
        color: '#e5e7eb',
        border: '1px solid rgba(148, 163, 184, 0.24)',
        boxShadow: '0 10px 28px rgba(0, 0, 0, 0.55)',
        fontSize: 11.5,
        lineHeight: 1.35,
        fontFamily: 'var(--font-sans)',
        pointerEvents: 'none',
        whiteSpace: 'normal',
        wordBreak: 'break-word',
      }}
    >
      {tip.text}
    </div>
  );
}
