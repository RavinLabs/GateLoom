import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import './modelsPreview.css';
interface ModelsPreviewProps {
  models: string[];
  model: string;
  fastModel: string;
  strongModel: string;
  onSelectModel: (id: string) => void;
  onSelectFast: (id: string) => void;
  onSelectStrong: (id: string) => void;
}
export function ModelsPreview({ models, model, fastModel, strongModel, onSelectModel, onSelectFast, onSelectStrong }: ModelsPreviewProps) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? models.filter((m) => m.toLowerCase().includes(q)) : models;
  }, [models, query]);

  return (
    <div className="models-preview" aria-label="Discovered models preview">
      <div className="models-preview-head">
        <span>Models preview</span>
        <span>{query.trim() ? `${filtered.length} / ${models.length}` : `${models.length} found`}</span>
      </div>
      {models.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '0 9px',
            margin: '8px 8px 4px',
            height: 32,
            borderRadius: 8,
            border: '1px solid var(--border-strong)',
            background: 'var(--bg)',
          }}
        >
          <Search size={13} className="muted" style={{ flexShrink: 0 }} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search models…"
            aria-label="Search discovered models"
            style={{
              flex: 1,
              minWidth: 0,
              border: 'none',
              background: 'transparent',
              color: 'var(--text)',
              fontSize: 12,
              fontFamily: 'var(--font-sans)',
              padding: 0,
              outline: 'none',
              boxShadow: 'none',
            }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear model search"
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--muted)',
                display: 'flex',
                alignItems: 'center',
                padding: 2,
                cursor: 'pointer',
              }}
            >
              <X size={12} />
            </button>
          )}
        </div>
      )}
      <div className="models-preview-list">
        {models.length === 0 && (
          <p className="muted" style={{ padding: '10px 8px' }}>
            No models discovered yet. Click “Discover models” — results appear here for one-click selection.
          </p>
        )}
        {models.length > 0 && filtered.length === 0 && (
          <p className="muted" style={{ padding: '10px 8px' }}>
            No models match “{query}”.
          </p>
        )}
        {filtered.map((m) => (
          <div key={m} className={`model-row ${model === m ? 'model-row-active' : ''}`}>
            <button
              className="model-row-id"
              style={{ background: 'none', border: 'none', color: 'inherit', font: 'inherit', textAlign: 'left', cursor: 'pointer', padding: 0 }}
              onClick={() => onSelectModel(m)}
              title={`Use ${m} as advisor model`}
            >
              {m}
            </button>
            {model === m && <span className="model-row-tag">advisor</span>}
            {fastModel === m && <span className="model-row-tag">fast</span>}
            {strongModel === m && <span className="model-row-tag">strong</span>}
            <span className="model-row-actions">
              <button onClick={() => onSelectFast(m)} title="Use as fast model">Fast</button>
              <button onClick={() => onSelectStrong(m)} title="Use as strong model">Strong</button>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
