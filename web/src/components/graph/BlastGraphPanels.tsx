import { useState } from 'react';
import { ArrowRight, Check, Copy, Download, Eye, FileCode2, GitBranch, Map as MapIcon, Maximize2, RotateCcw, Search, Tag, X } from 'lucide-react';
import type { CrossFileChain, Finding, GraphNodeData } from '../../api/api.ts';
import { statusColor, statusShort, type StatusFilter } from './BlastGraphNodes.tsx';
export interface BlastGraphToolbarProps {
  statusFilter: StatusFilter;
  onStatusFilter: (f: StatusFilter) => void;
  search: string;
  onSearch: (v: string) => void;
  counts: { files: number; findings: number; chains: number; edges: number };
  showLabels: boolean;
  onToggleLabels: () => void;
  showMiniMap: boolean;
  onToggleMiniMap: () => void;
  hasFilters?: boolean;
  onClearFilters?: () => void;
  onFit: () => void;
  onExport: () => void;
}
const FILTER_OPTIONS: Array<{ id: StatusFilter; label: string; dot?: string }> = [
  { id: 'all', label: 'All' },
  { id: 'open', label: 'Open', dot: '#f87171' },
  { id: 'fixed_verified', label: 'Fixed', dot: '#4ade80' },
  { id: 'manual_review', label: 'Manual', dot: '#fbbf24' },
  { id: 'suppressed_context', label: 'Context', dot: '#64748b' },
];
export function BlastGraphToolbar(props: BlastGraphToolbarProps) {
  const { statusFilter, onStatusFilter, search, onSearch, counts, showLabels, onToggleLabels, showMiniMap, onToggleMiniMap, hasFilters, onClearFilters, onFit, onExport } = props;
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  return (
      <div className="gg-toolbar">
        <div className="gg-filters" role="tablist" aria-label="Filter findings by status">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`gg-filter-pill ${statusFilter === opt.id ? 'active' : ''}`}
              onClick={() => onStatusFilter(opt.id)}
            >
              {opt.dot && <i style={{ background: opt.dot }} />}
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
        <label className="gg-search">
          <Search size={13} />
          <input
            type="text"
            placeholder="Filter rule, file, chain..."
            value={search}
            onChange={(e) => onSearch(e.target.value)}
          />
          {search && (
            <button type="button" className="gg-search-clear" onClick={() => onSearch('')} aria-label="Clear filter">
              <X size={12} />
            </button>
          )}
        </label>
        <div className="gg-tools">
          <span className="gg-counts">
            {plural(counts.files, 'file')} · {plural(counts.findings, 'finding')} · {plural(counts.chains, 'chain')} · {plural(counts.edges, 'edge')}
          </span>
          {hasFilters && onClearFilters && (
            <button
              type="button"
              className="gg-tool-btn"
              onClick={onClearFilters}
              title="Clear filters"
              aria-label="Clear filters"
            >
              <RotateCcw size={13} />
            </button>
          )}
          <button
            type="button"
            className={`gg-tool-btn ${showLabels ? 'active' : ''}`}
            onClick={onToggleLabels}
            title="Toggle edge labels"
          >
            <Tag size={13} />
          </button>
          <button
            type="button"
            className={`gg-tool-btn ${showMiniMap ? 'active' : ''}`}
            onClick={onToggleMiniMap}
            title="Toggle minimap"
          >
            <MapIcon size={13} />
          </button>
          <button
            type="button"
            className="gg-tool-btn"
            onClick={onFit}
            title="Fit graph to view"
          >
            <Maximize2 size={13} />
          </button>
          <button
            type="button"
            className="gg-tool-btn"
            onClick={onExport}
            title="Export graph JSON"
          >
            <Download size={13} />
          </button>
        </div>
      </div>
  );
}
export interface BlastGraphInspectorProps {
  selectedFinding?: Finding;
  selectedChain?: CrossFileChain;
  selectedFile?: GraphNodeData;
  selectedFileFindings: Finding[];
  onClose: () => void;
  onOpenFinding?: (id: string) => void;
  onPreviewFile?: (path: string) => void;
  onSelectNode: (id: string) => void;
}
export function BlastGraphInspector({ selectedFinding, selectedChain, selectedFile, selectedFileFindings, onClose, onOpenFinding, onPreviewFile, onSelectNode }: BlastGraphInspectorProps) {
  const onFindingClick = onOpenFinding;
  const [copiedLoc, setCopiedLoc] = useState(false);
  const copyLocation = (text: string) => {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedLoc(true);
    window.setTimeout(() => setCopiedLoc(false), 1500);
  };
  return (
          <aside className="gg-inspector" aria-label="Node details">
            <div className="gg-ins-head">
              <div className="gg-ins-title">
                {selectedFinding ? (
                  <><GitBranch size={14} /> <span>{selectedFinding.ruleId}</span></>
                ) : selectedChain ? (
                  <><GitBranch size={14} /> <span>{selectedChain.chainId}</span></>
                ) : (
                  <><FileCode2 size={14} /> <span>{selectedFile?.label ?? 'Node'}</span></>
                )}
              </div>
              <button type="button" className="gg-ins-close" onClick={onClose} aria-label="Close inspector">
                <X size={14} />
              </button>
            </div>
            {selectedFinding && (
              <div className="gg-ins-body">
                <div className="gg-ins-badges">
                  <span className="gg-finding-badge" style={{ color: statusColor(selectedFinding.status), borderColor: `${statusColor(selectedFinding.status)}44` }}>
                    {statusShort(selectedFinding.status)}
                  </span>
                  <span className="gg-ins-sev">{selectedFinding.severity.toUpperCase()}</span>
                </div>
                <h4 className="gg-ins-heading">{selectedFinding.title}</h4>
                <div className="gg-ins-loc">{selectedFinding.filePath}:{selectedFinding.line}</div>
                {selectedFinding.snippet && (
                  <pre className="gg-ins-code">{selectedFinding.snippet}</pre>
                )}
                <p className="gg-ins-text">{selectedFinding.description}</p>
                {selectedFinding.contextNote && (
                  <div className="gg-ins-note">Context rule: {selectedFinding.contextNote}</div>
                )}
                <div className="gg-ins-hint">
                  <b>Remediation:</b> {selectedFinding.remediationHint}
                </div>
                <div className="gg-ins-actions">
                  {onFindingClick && (
                    <button type="button" className="btn btn-primary" onClick={() => onFindingClick(selectedFinding.id)}>
                      Open in Findings <ArrowRight size={12} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn"
                    onClick={() => copyLocation(`${selectedFinding.filePath}:${selectedFinding.line}`)}
                  >
                    {copiedLoc ? <Check size={12} /> : <Copy size={12} />}
                    {copiedLoc ? 'Copied' : 'Copy'}
                  </button>
                  {onPreviewFile && (
                    <button type="button" className="btn" onClick={() => onPreviewFile(selectedFinding.filePath)}>
                      <Eye size={12} /> Preview file
                    </button>
                  )}
                </div>
              </div>
            )}
            {selectedChain && (
              <div className="gg-ins-body">
                <div className="gg-ins-badges">
                  <span className="gg-finding-badge" style={{ color: statusColor(selectedChain.status), borderColor: `${statusColor(selectedChain.status)}44` }}>
                    {statusShort(selectedChain.status)}
                  </span>
                  <span className="gg-ins-sev">{selectedChain.severity.toUpperCase()}</span>
                </div>
                <h4 className="gg-ins-heading">{selectedChain.title}</h4>
                <p className="gg-ins-text">{selectedChain.explanation}</p>
                <div className="gg-ins-note">{selectedChain.whyCrossFileMatters}</div>
                <div className="gg-ins-section-lbl">Linked evidence</div>
                <div className="gg-ins-list">
                  {selectedChain.links.map((link, idx) => (
                    <button
                      key={`${link.filePath}:${link.line}:${idx}`}
                      type="button"
                      className="gg-ins-item"
                      onClick={() => onPreviewFile?.(link.filePath)}
                    >
                      <span className="gg-ins-role">{link.role}</span>
                      <code>{link.filePath}:{link.line}</code>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {selectedFile && !selectedFinding && !selectedChain && (
              <div className="gg-ins-body">
                <div className="gg-ins-badges">
                  <span className="gg-file-kind">{selectedFile.kind}</span>
                  <span className="gg-finding-badge" style={{ color: statusColor(selectedFile.status), borderColor: `${statusColor(selectedFile.status)}44` }}>
                    {statusShort(selectedFile.status)}
                  </span>
                </div>
                <div className="gg-ins-loc">{selectedFile.filePath}</div>
                <div className="gg-ins-actions">
                  {selectedFile.filePath && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => copyLocation(selectedFile.filePath!)}
                    >
                      {copiedLoc ? <Check size={12} /> : <Copy size={12} />}
                      {copiedLoc ? 'Copied' : 'Copy path'}
                    </button>
                  )}
                  {onPreviewFile && selectedFile.filePath && (
                    <button type="button" className="btn" onClick={() => onPreviewFile(selectedFile.filePath!)}>
                      <Eye size={12} /> Preview file
                    </button>
                  )}
                </div>
                <div className="gg-ins-section-lbl">Findings in file ({selectedFileFindings.length})</div>
                {selectedFileFindings.length === 0 ? (
                  <p className="muted" style={{ margin: 0, fontSize: 12 }}>No findings recorded for this file.</p>
                ) : (
                  <div className="gg-ins-list">
                    {selectedFileFindings.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className="gg-ins-item"
                        onClick={() => onSelectNode(`finding:${f.id}`)}
                      >
                        <span className="gg-ins-item-top">
                          <span className={`gg-sev gg-sev-${f.severity}`} />
                          <b>{f.ruleId}</b>
                          <span className="gg-finding-line">L{f.line}</span>
                          <span style={{ color: statusColor(f.status), marginLeft: 'auto', fontSize: 10, fontFamily: 'var(--font-mono)' }}>
                            {statusShort(f.status)}
                          </span>
                        </span>
                        <span className="gg-ins-item-sub">{f.title}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </aside>
  );
}
