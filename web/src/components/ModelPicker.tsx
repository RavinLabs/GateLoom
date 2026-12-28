import { useMemo, useState } from 'react';
import { AudioLines, Brain, Check, FileText, Image as ImageIcon, Loader2, Radar, Search, Video, Wrench } from 'lucide-react';
import { clampEffort, detectCapability, EFFORT_ORDER } from '../modelCatalog.ts';
import { EFFORTS, type Effort } from '../settings.ts';

interface ModelPickerProps {
  open: boolean;
  models: string[];
  currentModel: string;
  effort: Effort;
  discovering: boolean;
  providerLabel: string;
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

function CapRow({ icon: Icon, label, supported }: { icon: typeof Brain; label: string; supported: boolean }) {
  return (
    <div className="mp-cap-row">
      <Icon size={13} className="muted" />
      <span>{label}</span>
      {supported ? <Check size={13} className="mp-cap-yes" /> : <span className="muted">—</span>}
    </div>
  );
}

export function ModelPicker({
  open,
  models,
  currentModel,
  effort,
  discovering,
  providerLabel,
  onClose,
  onSelect,
  onEffort,
  onDiscover,
}: ModelPickerProps) {
  const [query, setQuery] = useState('');
  const [previewId, setPreviewId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? models.filter((m) => m.toLowerCase().includes(q)) : models;
  }, [models, query]);

  const previewModel = previewId ?? currentModel;
  const cap = detectCapability(previewModel);
  const effectiveEffort = clampEffort(currentModel, effort);
  const currentCap = detectCapability(currentModel);

  if (!open) return null;

  return (
    <div className="model-picker model-picker-wide" role="dialog" aria-label="Select model">
      <div className="model-picker-grid">
        <div className="model-picker-main">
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
                onMouseEnter={() => setPreviewId(m)}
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
        </div>

        <div className="model-picker-detail">
          <div className="mp-detail-title" title={previewModel}>{previewModel}</div>
          <div className="mp-detail-row"><span>Provider</span><strong>{providerLabel}</strong></div>
          <div className="mp-detail-row">
            <span>Context</span>
            <strong>{cap.context ? cap.context.toLocaleString() : '—'}</strong>
          </div>
          <div className="mp-caps">
            <CapRow icon={ImageIcon} label="Image" supported={cap.image} />
            <CapRow icon={FileText} label="PDF" supported={cap.pdf} />
            <CapRow icon={AudioLines} label="Audio" supported={cap.audio} />
            <CapRow icon={Video} label="Video" supported={cap.video} />
            <CapRow icon={Brain} label="Reasoning" supported={cap.reasoning} />
            <CapRow icon={Wrench} label="Tools" supported={cap.tools} />
          </div>
          <p className="muted" style={{ fontSize: 10, marginTop: 8 }}>
            Capabilities auto-detected from built-in catalog — verify at your provider.
          </p>
        </div>
      </div>

      <div className="model-picker-effort" aria-label="Thinking effort">
        {EFFORTS.map((e) => {
          const supported = currentCap.efforts.includes(e);
          return (
            <button
              key={e}
              className={effectiveEffort === e ? 'effort-active' : ''}
              disabled={!supported}
              title={
                supported
                  ? `Thinking effort: ${EFFORT_LABEL[e]}`
                  : `${currentModel} does not support ${EFFORT_LABEL[e]} thinking — auto-detected from catalog`
              }
              onClick={() => onEffort(e)}
              aria-pressed={effectiveEffort === e}
            >
              {EFFORT_LABEL[e]}
            </button>
          );
        })}
      </div>
      <p className="muted" style={{ fontSize: 10, margin: '6px 2px 0' }}>
        {currentCap.reasoning
          ? `Thinking: ${EFFORT_LABEL[effectiveEffort]} (auto-clamped to what ${currentModel} supports; sent as reasoning_effort).`
          : `${currentModel} has no reasoning modes — effort is disabled and nothing extra is sent.`}
      </p>
    </div>
  );
}

export { EFFORT_ORDER };
