import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileCode2,
  GitBranch,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { Finding, ScanRun } from '../../api/api.ts';
import type { AppView } from '../layout/Sidebar.tsx';
import { CustomSelect, type SelectOption } from '../ui/CustomSelect.tsx';
import { CATEGORY_META, categoryForRuleId, type UiScanCategory } from '../overview/scanCategories.ts';
import { statusClass } from './statusClass.ts';
import './findingsList.css';

interface FindingsListProps {
  run: ScanRun;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onPreviewFile?: (filePath: string) => void;
  onNavigate?: (view: AppView) => void;
}

type SortKey = 'severity' | 'status' | 'file' | 'rule';

const SEVERITY_RANK: Record<Finding['severity'], number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const STATUS_RANK: Record<Finding['status'], number> = {
  open: 0,
  manual_review: 1,
  fixed_verified: 2,
  suppressed_context: 3,
};

const SEVERITY_OPTIONS: SelectOption[] = [
  { value: '', label: 'All severities' },
  { value: 'critical', label: 'Critical', hint: 'Highest priority' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

const STATUS_OPTIONS: SelectOption[] = [
  { value: '', label: 'All statuses' },
  { value: 'open', label: 'Open', hint: 'Needs remediation' },
  { value: 'fixed_verified', label: 'Fixed & verified' },
  { value: 'manual_review', label: 'Manual review' },
  { value: 'suppressed_context', label: 'Suppressed context' },
];

const SORT_OPTIONS: SelectOption[] = [
  { value: 'severity', label: 'Sort: Severity' },
  { value: 'status', label: 'Sort: Status' },
  { value: 'file', label: 'Sort: File' },
  { value: 'rule', label: 'Sort: Rule' },
];

const CATEGORY_OPTIONS: SelectOption[] = [
  { value: '', label: 'All categories' },
  ...(Object.keys(CATEGORY_META) as UiScanCategory[]).map((k) => ({ value: k, label: CATEGORY_META[k].short })),
];

function formatStatus(status: Finding['status']): string {
  return status.replace(/_/g, ' ');
}

export function FindingsList({ run, selectedId, onSelect, onPreviewFile, onNavigate }: FindingsListProps) {
  const [severity, setSeverity] = useState('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('severity');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const counts = useMemo(() => {
    const byStatus = { open: 0, fixed_verified: 0, manual_review: 0, suppressed_context: 0 };
    const bySev = { critical: 0, high: 0, medium: 0, low: 0 };
    for (const f of run.findings) {
      byStatus[f.status] = (byStatus[f.status] ?? 0) + 1;
      bySev[f.severity] = (bySev[f.severity] ?? 0) + 1;
    }
    return { byStatus, bySev };
  }, [run.findings]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = run.findings.filter(
      (f) =>
        (!severity || f.severity === severity) &&
        (!status || f.status === status) &&
        (!category || categoryForRuleId(f.ruleId) === category) &&
        (!q ||
          f.ruleId.toLowerCase().includes(q) ||
          f.title.toLowerCase().includes(q) ||
          f.filePath.toLowerCase().includes(q) ||
          f.description.toLowerCase().includes(q))
    );
    return [...filtered].sort((a, b) => {
      if (sortBy === 'file') return a.filePath.localeCompare(b.filePath) || a.line - b.line;
      if (sortBy === 'rule') return a.ruleId.localeCompare(b.ruleId) || SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
      if (sortBy === 'status') return STATUS_RANK[a.status] - STATUS_RANK[b.status] || SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
      return SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || STATUS_RANK[a.status] - STATUS_RANK[b.status] || a.filePath.localeCompare(b.filePath);
    });
  }, [run.findings, severity, status, category, query, sortBy]);

  const hasFilters = Boolean(severity || status || category || query.trim());
  const selected = run.findings.find((f) => f.id === selectedId) ?? null;

  const relatedChains = useMemo(() => {
    if (!selected) return [];
    return run.chains.filter((c) => c.relatedFindingIds.includes(selected.id));
  }, [run.chains, selected]);

  const clearFilters = () => {
    setSeverity('');
    setStatus('');
    setCategory('');
    setQuery('');
  };

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1600);
  };

  const exportJson = () => {
    const blob = new Blob(
      [JSON.stringify({ scanId: run.id, sourceRef: run.sourceRef, exportedAt: new Date().toISOString(), count: visible.length, findings: visible }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gateloom-findings-${run.id.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="card fl-shell">
      <div className="fl-header">
        <div className="fl-title-group">
          <div className="fl-title-row">
            <h2>Findings</h2>
            <span className="fl-count-pill">
              {visible.length} of {run.findings.length}
            </span>
          </div>
          <div className="fl-subtitle" title={run.sourceRef}>
            {run.sourceRef} · {run.summary.totalFiles} file{run.summary.totalFiles === 1 ? '' : 's'} scanned
          </div>
        </div>
        {run.findings.length > 0 && (
          <div className="fl-header-actions">
            <button type="button" className="btn" onClick={exportJson} disabled={visible.length === 0}>
              <Download size={13} /> Export JSON
            </button>
          </div>
        )}
      </div>

      <div className="fl-kpi-strip" role="group" aria-label="Filter findings by status summary">
        <button
          type="button"
          className={`fl-kpi ${status === '' ? 'fl-kpi-active' : ''}`}
          onClick={() => setStatus('')}
        >
          <span className="fl-kpi-num">{run.findings.length}</span>
          <span className="fl-kpi-lbl">Total findings</span>
        </button>
        <button
          type="button"
          className={`fl-kpi ${status === 'open' ? 'fl-kpi-active' : ''}`}
          onClick={() => setStatus((s) => (s === 'open' ? '' : 'open'))}
        >
          <span className={`fl-kpi-num ${counts.byStatus.open > 0 ? 'red' : ''}`}>{counts.byStatus.open}</span>
          <span className="fl-kpi-lbl">Open</span>
        </button>
        <button
          type="button"
          className={`fl-kpi ${status === 'fixed_verified' ? 'fl-kpi-active' : ''}`}
          onClick={() => setStatus((s) => (s === 'fixed_verified' ? '' : 'fixed_verified'))}
        >
          <span className={`fl-kpi-num ${counts.byStatus.fixed_verified > 0 ? 'green' : ''}`}>{counts.byStatus.fixed_verified}</span>
          <span className="fl-kpi-lbl">Fixed & verified</span>
        </button>
        <button
          type="button"
          className={`fl-kpi ${status === 'manual_review' ? 'fl-kpi-active' : ''}`}
          onClick={() => setStatus((s) => (s === 'manual_review' ? '' : 'manual_review'))}
        >
          <span className={`fl-kpi-num ${counts.byStatus.manual_review > 0 ? 'amber' : ''}`}>{counts.byStatus.manual_review}</span>
          <span className="fl-kpi-lbl">Manual review</span>
        </button>
        <button
          type="button"
          className={`fl-kpi ${status === 'suppressed_context' ? 'fl-kpi-active' : ''}`}
          onClick={() => setStatus((s) => (s === 'suppressed_context' ? '' : 'suppressed_context'))}
        >
          <span className="fl-kpi-num slate">{counts.byStatus.suppressed_context}</span>
          <span className="fl-kpi-lbl">Suppressed context</span>
        </button>
      </div>

      {run.findings.length > 0 && (
        <div className="fl-sev-bar" role="group" aria-label="Quick severity filters">
          {(['critical', 'high', 'medium', 'low'] as const).map((sev) => (
            <button
              key={sev}
              type="button"
              className={`fl-sev-chip fl-sev-${sev} ${severity === sev ? 'fl-sev-chip-active' : ''}`}
              onClick={() => setSeverity((cur) => (cur === sev ? '' : sev))}
            >
              <span className="fl-sev-dot" aria-hidden="true" />
              <span>{sev}</span>
              <strong>{counts.bySev[sev]}</strong>
            </button>
          ))}
        </div>
      )}

      <div className="fl-toolbar">
        <div className="fl-search-wrap">
          <Search size={14} className="fl-search-icon" aria-hidden="true" />
          <input
            type="search"
            className="fl-search"
            placeholder="Search rule, title, file…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search findings"
          />
        </div>
        <div className="fl-select-slot">
          <CustomSelect
            value={severity}
            options={SEVERITY_OPTIONS}
            onChange={setSeverity}
            ariaLabel="Filter by severity"
          />
        </div>
        <div className="fl-select-slot">
          <CustomSelect
            value={status}
            options={STATUS_OPTIONS}
            onChange={setStatus}
            ariaLabel="Filter by status"
          />
        </div>
        <div className="fl-select-slot-sort">
          <CustomSelect
            value={category}
            options={CATEGORY_OPTIONS}
            onChange={setCategory}
            ariaLabel="Filter by category"
          />
        </div>
        <div className="fl-select-slot-sort">
          <CustomSelect
            value={sortBy}
            options={SORT_OPTIONS}
            onChange={(v) => setSortBy(v as SortKey)}
            ariaLabel="Sort findings"
          />
        </div>
        {hasFilters && (
          <button type="button" className="fl-clear-btn" onClick={clearFilters}>
            <RotateCcw size={12} /> Clear
          </button>
        )}
      </div>

      <div className={`fl-body ${selected ? 'fl-body-split' : ''}`}>
        <div className="fl-list">
          {visible.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`fl-row fl-row-${f.severity} ${f.id === selectedId ? 'fl-row-selected' : ''}`}
              onClick={() => onSelect(f.id === selectedId ? null : f.id)}
            >
              <div className="fl-row-meta">
                <span className={`badge ${statusClass(f.status)}`}>{formatStatus(f.status)}</span>
                <span className={`fl-sev-badge fl-sev-badge-${f.severity}`}>{f.severity}</span>
                <span
                  className="rule-tag"
                  style={{ color: CATEGORY_META[categoryForRuleId(f.ruleId)].color, borderColor: `${CATEGORY_META[categoryForRuleId(f.ruleId)].color}44` }}
                >
                  {CATEGORY_META[categoryForRuleId(f.ruleId)].short}
                </span>
                <span className="rule-tag">{f.ruleId}</span>
                <code className="fl-row-loc">{f.filePath}:{f.line}</code>
              </div>
              <div className="fl-row-title">{f.title}</div>
            </button>
          ))}

          {run.findings.length === 0 && (
            <div className="fl-empty">
              <div className="fl-empty-icon fl-empty-icon-clean">
                <ShieldCheck size={20} />
              </div>
              <h3 className="fl-empty-title">Clean scan — 0 findings detected</h3>
              <p className="fl-empty-desc">
                GateLoom completed {run.summary.checksPerformed.length} deterministic check
                {run.summary.checksPerformed.length === 1 ? '' : 's'} across {run.summary.totalFiles} file
                {run.summary.totalFiles === 1 ? '' : 's'} in <code>{run.sourceRef}</code> with no issues flagged.
              </p>
              {onNavigate && (
                <div className="fl-empty-actions">
                  <button type="button" className="btn" onClick={() => onNavigate('graph')}>
                    <GitBranch size={13} /> Blast-Radius Graph
                  </button>
                  <button type="button" className="btn" onClick={() => onNavigate('overview')}>
                    Overview
                  </button>
                </div>
              )}
            </div>
          )}

          {run.findings.length > 0 && visible.length === 0 && (
            <div className="fl-empty">
              <div className="fl-empty-icon">
                <Search size={18} />
              </div>
              <h3 className="fl-empty-title">No findings match the current filters</h3>
              <p className="fl-empty-desc">
                {run.findings.length} finding{run.findings.length === 1 ? '' : 's'} exist in this scan, but none match your active search or dropdown filters.
              </p>
              <div className="fl-empty-actions">
                <button type="button" className="btn btn-primary" onClick={clearFilters}>
                  <RotateCcw size={13} /> Clear filters
                </button>
              </div>
            </div>
          )}
        </div>

        {selected && (
          <aside className="fl-detail" aria-label="Finding details">
            <div className="fl-detail-head">
              <div className="fl-detail-title">
                <span className="rule-tag" style={{ marginRight: 6 }}>{selected.ruleId}</span>
                {selected.title}
              </div>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => onSelect(null)}
                aria-label="Close details"
              >
                <X size={14} />
              </button>
            </div>

            <div className="fl-row-meta">
              <span className={`badge ${statusClass(selected.status)}`}>{formatStatus(selected.status)}</span>
              <span className={`fl-sev-badge fl-sev-badge-${selected.severity}`}>{selected.severity}</span>
            </div>

            <div className="fl-detail-loc-bar">
              <code className="fl-loc-pill">{selected.filePath}:{selected.line}</code>
              <button
                type="button"
                className="btn"
                onClick={() => copyText('loc', `${selected.filePath}:${selected.line}`)}
                aria-label="Copy file location"
              >
                {copiedKey === 'loc' ? <Check size={12} /> : <Copy size={12} />}
                {copiedKey === 'loc' ? 'Copied' : 'Copy'}
              </button>
              {onPreviewFile && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => onPreviewFile(selected.filePath)}
                >
                  <FileCode2 size={12} /> Open file
                </button>
              )}
            </div>

            <pre className="fl-snippet"><code>{selected.snippet}</code></pre>

            <p className="fl-desc">{selected.description}</p>

            {selected.contextNote && (
              <div className="fl-callout fl-callout-ctx">
                <span className="fl-callout-label">Cross-file context</span>
                {selected.contextNote}
              </div>
            )}

            {relatedChains.length > 0 && (
              <div className="fl-callout fl-callout-chain">
                <span className="fl-callout-label">
                  Linked blast-radius chain{relatedChains.length === 1 ? '' : 's'} ({relatedChains.length})
                </span>
                {relatedChains.map((c) => c.title).join(' · ')}
              </div>
            )}

            <div className="fl-callout fl-callout-fix">
              <span className="fl-callout-label">Remediation</span>
              {selected.remediationHint}
            </div>
          </aside>
        )}
      </div>
    </section>
  );
}
