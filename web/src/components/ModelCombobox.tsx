import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import './customSelect.css';

interface ModelComboboxProps {
  value: string;
  options: string[];
  placeholder?: string;
  ariaLabel?: string;
  onChange: (value: string) => void;
}

/**
 * Searchable rounded-square model combobox replacing the ugly native HTML <datalist> popup.
 * Allows both free-text model IDs and clicking any discovered model.
 */
export function ModelCombobox({ value, options, placeholder, ariaLabel, onChange }: ModelComboboxProps) {
  const [open, setOpen] = useState(false);
  const [filterActive, setFilterActive] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
        setFilterActive(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
        setFilterActive(false);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = filterActive ? value.trim().toLowerCase() : '';
    if (!q) return options;
    return options.filter((m) => m.toLowerCase().includes(q));
  }, [options, value, filterActive]);

  return (
    <div className={`cs-wrap ${open ? 'cs-open' : ''}`} ref={wrapRef}>
      <div
        className="cs-trigger"
        style={{ padding: '0 8px 0 11px', gap: 6, cursor: 'text' }}
        onClick={() => {
          if (options.length > 0) setOpen(true);
        }}
      >
        <input
          type="text"
          value={value}
          placeholder={placeholder}
          aria-label={ariaLabel}
          onFocus={() => {
            if (options.length > 0) setOpen(true);
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setFilterActive(true);
            if (options.length > 0) setOpen(true);
          }}
          style={{
            flex: 1,
            minWidth: 0,
            border: 'none',
            background: 'transparent',
            color: 'var(--text)',
            fontSize: 12.5,
            fontFamily: 'var(--font-mono)',
            padding: 0,
            outline: 'none',
            boxShadow: 'none',
          }}
        />
        {options.length > 0 && (
          <button
            type="button"
            tabIndex={-1}
            aria-label={`Toggle ${ariaLabel ?? 'model'} list`}
            onClick={(e) => {
              e.stopPropagation();
              setFilterActive(false);
              setOpen((v) => !v);
            }}
            style={{
              border: 'none',
              background: 'transparent',
              padding: 2,
              display: 'flex',
              alignItems: 'center',
              cursor: 'pointer',
              color: 'var(--muted)',
            }}
          >
            <ChevronDown size={14} className="cs-chevron" />
          </button>
        )}
      </div>

      {open && filtered.length > 0 && (
        <div
          className="cs-menu"
          role="listbox"
          aria-label={ariaLabel}
          style={{
            borderRadius: 12,
            padding: 6,
            maxHeight: 248,
            gap: 2,
            border: '1px solid var(--border-strong)',
          }}
        >
          {filtered.map((m) => {
            const selected = m === value;
            return (
              <button
                key={m}
                type="button"
                role="option"
                aria-selected={selected}
                className={`cs-option ${selected ? 'cs-option-selected' : ''}`}
                style={{
                  borderRadius: 8,
                  padding: '7px 10px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12,
                }}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(m);
                  setFilterActive(false);
                  setOpen(false);
                }}
              >
                <span
                  className="cs-opt-label"
                  style={{
                    fontWeight: selected ? 600 : 400,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {m}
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
