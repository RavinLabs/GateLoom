import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import './customSelect.css';
export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
}
interface CustomSelectProps {
  value: string;
  options: SelectOption[];
  placeholder?: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
  disabled?: boolean;
}
export function CustomSelect({ value, options, placeholder = 'Select…', onChange, ariaLabel, disabled = false }: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  const active = options.find((o) => o.value === value);
  return (
    <div className={`cs-wrap ${open ? 'cs-open' : ''}`} ref={wrapRef}>
      <button
        type="button"
        disabled={disabled}
        className="cs-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="cs-value">{active ? active.label : placeholder}</span>
        <ChevronDown size={14} className="cs-chevron" />
      </button>
      {open && (
        <div className="cs-menu" role="listbox" aria-label={ariaLabel}>
          {options.map((opt) => {
            const selected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                className={`cs-option ${selected ? 'cs-option-selected' : ''}`}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
              >
                <span className="cs-opt-text">
                  <span className="cs-opt-label">{opt.label}</span>
                  {opt.hint && <span className="cs-opt-hint">{opt.hint}</span>}
                </span>
                {selected && <Check size={13} className="cs-check" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
