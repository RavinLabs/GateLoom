import { useMemo, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { PROVIDER_CATALOG, type ProviderPresetFull } from '../settings.ts';

interface ProviderPickerProps {
  selectedId: string;
  onSelect: (preset: ProviderPresetFull) => void;
}

function hostOf(url: string): string {
  if (!url) return 'set your endpoint';
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

export function ProviderPicker({ selectedId, onSelect }: ProviderPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selected = PROVIDER_CATALOG.find((p) => p.id === selectedId) ?? PROVIDER_CATALOG[0];
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return PROVIDER_CATALOG;
    return PROVIDER_CATALOG.filter(
      (p) =>
        p.label.toLowerCase().includes(q) ||
        hostOf(p.baseUrl).toLowerCase().includes(q) ||
        p.hint.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <div className="provider-picker-anchor">
      <button
        type="button"
        className="provider-picker-trigger"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span
          className="provider-tile"
          style={{ color: selected.tint, borderColor: `${selected.tint}55`, background: `${selected.tint}14` }}
        >
          {selected.initials}
        </span>
        <span className="provider-picker-label">{selected.label}</span>
        <ChevronDown size={14} className="muted" />
      </button>

      {open && (
        <div className="provider-picker-pop" role="listbox" aria-label="Providers">
          <div className="model-picker-search">
            <Search size={14} className="muted" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search providers…"
              aria-label="Search providers"
            />
          </div>
          <div className="provider-picker-list">
            {filtered.length === 0 && (
              <p className="muted" style={{ padding: '8px 10px' }}>No provider matches “{query}” — use Custom below.</p>
            )}
            {filtered.map((p) => (
              <button
                key={p.id}
                className={`provider-picker-row ${p.id === selectedId ? 'provider-picker-row-active' : ''}`}
                onClick={() => {
                  onSelect(p);
                  setOpen(false);
                  setQuery('');
                }}
                role="option"
                aria-selected={p.id === selectedId}
              >
                <span className="provider-tile" style={{ color: p.tint, borderColor: `${p.tint}55`, background: `${p.tint}14` }}>
                  {p.initials}
                </span>
                <span className="provider-picker-meta">
                  <span className="provider-picker-name">{p.label}</span>
                  <span className="provider-picker-host">{hostOf(p.baseUrl)}</span>
                </span>
                {p.id === selectedId && <Check size={14} className="muted" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
