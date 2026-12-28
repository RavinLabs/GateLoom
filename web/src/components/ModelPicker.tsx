import { useMemo, useState } from 'react';
import { Check, Loader2, Radar, Search } from 'lucide-react';
import { EFFORTS, type Effort } from '../settings.ts';

interface ModelPickerProps {
  open: boolean;
  models: string[];
  currentModel: string;
  effort: Effort;
  discovering: boolean;
  onClose: () => void;
  onSelect: (model: string) => void;
  onEffort: (effort: Effort) => void;
  onDiscover: () => void;
}

const EFFORT_LABEL: Record<Effort, string> = {
  minimal: 'Minimal',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'XHigh',
  max: 'Max',
};

export function ModelPicker({
  open,
  models,
  currentModel,
  effort,
  discovering,
  onClose,
  onSelect,
  onEffort,
  onDiscover,
}: ModelPickerProps) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? models.filter((m) => m.toLowerCase().includes(q)) : models;
  }, [models, query]);

  if (!open) return null;

  return (
    <div className="model-picker" role="dialog" aria-label="Select model">
      <div className="model-picker-search">
        <Search size={14} className="muted" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search models"
          aria-label="Search models"
        />
        <button className="btn btn-ghost" onClick={onDiscover} disabled={discovering} title="Discover models from provider /models endpoint">
          {discovering ? <Loader2 size={13} /> : <Radar size={13} />} Discover
        </button>
      </div>
      <div className="model-picker-list">
        {filtered.length === 0 && (
          <p className="muted" style={{ padding: '8px 10px' }}>
            No models listed yet — click Discover (uses your Settings provider), or type a model id in Settings.
          </p>
        )}
        {filtered.map((m) => (
          <button
            key={m}
            className={`model-picker-row ${m === currentModel ? 'model-picker-row-active' : ''}`}
            onClick={() => {
              onSelect(m);
              onClose();
            }}
          >
            <span className="model-picker-id">{m}</span>
            {m === currentModel && <Check size={14} className="muted" />}
          </button>
        ))}
      </div>
      <div className="model-picker-effort" aria-label="Effort">
        {EFFORTS.map((e) => (
          <button
            key={e}
            className={effort === e ? 'effort-active' : ''}
            onClick={() => onEffort(e)}
            aria-pressed={effort === e}
          >
            {EFFORT_LABEL[e]}
          </button>
        ))}
      </div>
    </div>
  );
}
