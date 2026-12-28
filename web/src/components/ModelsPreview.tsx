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
  return (
              <div className="models-preview" aria-label="Discovered models preview">
                <div className="models-preview-head">
                  <span>Models preview</span>
                  <span>{models.length} found</span>
                </div>
                <div className="models-preview-list">
                  {models.length === 0 && (
                    <p className="muted" style={{ padding: '10px 8px' }}>
                      No models discovered yet. Click “Discover models” — results appear here for one-click selection.
                    </p>
                  )}
                  {models.map((m) => (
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
