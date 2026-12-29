import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, ChevronDown } from 'lucide-react';

interface GlassSelectProps {
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  label?: string;
}

/** Custom rounded-square frosted liquid-glass dropdown (replaces native OS select popups). */
export function GlassSelect({ value, options, onChange, label }: GlassSelectProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() => Math.max(0, options.indexOf(value)));
  const rootRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    setActiveIndex(Math.max(0, options.indexOf(value)));
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((i) => (i + 1) % options.length);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((i) => (i - 1 + options.length) % options.length);
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        const next = options[activeIndex];
        if (next) onChange(next);
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, activeIndex, options, value, onChange]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        className="form-control flex items-center justify-between gap-3 text-left"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={label}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="truncate text-text">{value}</span>
        <ChevronDown
          size={16}
          className={`shrink-0 text-muted transition-transform duration-200 ${
            open ? 'rotate-180 text-accent' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            id={listboxId}
            role="listbox"
            initial={reduceMotion ? false : { opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: reduceMotion ? 0 : 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="glass-nav absolute left-0 right-0 z-30 mt-2 grid gap-1 rounded-2xl p-1.5"
          >
            {options.map((option, index) => {
              const selected = option === value;
              const focused = index === activeIndex;
              return (
                <li
                  key={option}
                  role="option"
                  aria-selected={selected}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => {
                    onChange(option);
                    setOpen(false);
                  }}
                  className={`flex cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                    selected
                      ? 'border border-accent/25 bg-accent/[0.14] text-accent'
                      : focused
                        ? 'border border-white/[0.12] bg-white/[0.08] text-text'
                        : 'border border-transparent text-muted'
                  }`}
                >
                  <span>{option}</span>
                  {selected && <Check size={14} className="shrink-0 text-accent" />}
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
