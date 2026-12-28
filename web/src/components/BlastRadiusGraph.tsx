import { useMemo, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import {
  ArrowRight,
  Download,
  Eye,
  FileCode2,
  GitBranch,
  Map as MapIcon,
  Maximize2,
  Search,
  Tag,
  X,
} from 'lucide-react';
import type { CrossFileChain, Finding, GraphEdgeData, GraphNodeData, ScanRun } from '../api.ts';
import './graph.css';

type StatusFilter = 'all' | 'open' | 'fixed_verified' | 'manual_review' | 'suppressed_context';

type FlowNodeData = {
  label: string;
  subtitle?: string;
  meta?: string;
  kind: string;
  status?: string;
  severity?: string;
  filePath?: string;
  line?: number;
  count?: number;
  fixedCount?: number;
  dim?: boolean;
  selected?: boolean;
};

type FlowNode = Node<FlowNodeData>;

function statusColor(status?: string): string {
  if (status === 'fixed_verified' || status === 'mitigated_verified' || status === 'valid') return '#4ade80';
  if (status === 'manual_review' || status === 'partial') return '#fbbf24';
  if (status === 'suppressed_context') return '#64748b';
  return '#f87171';
}

function statusShort(status?: string): string {
  if (status === 'fixed_verified') return 'FIXED';
  if (status === 'manual_review') return 'MANUAL';
  if (status === 'suppressed_context') return 'CONTEXT';
  if (status === 'open') return 'OPEN';
  if (status === 'mitigated_verified') return 'MITIGATED';
  if (status === 'partial') return 'PARTIAL';
  if (status === 'active') return 'ACTIVE';
  if (status === 'valid') return 'VALID';
  if (status === 'syntax_error') return 'SYNTAX ERR';
  return (status ?? '').toUpperCase();
}

function FileNodeView({ data }: NodeProps<FlowNode>) {
  const ok = data.status === 'valid';
  return (
    <div
      className={`gg-node gg-file ${data.dim ? 'gg-node-dim' : ''} ${data.selected ? 'gg-node-selected' : ''}`}
      style={{ borderLeftColor: ok ? '#38bdf8' : '#f87171' }}
    >
      <Handle type="target" position={Position.Left} id="in" className="gg-handle" />
      <div className="gg-file-top">
        <span className="gg-file-kind">{data.kind}</span>
        <span className="gg-file-syntax" style={{ color: ok ? '#4ade80' : '#f87171' }}>
          {ok ? 'parsed' : 'error'}
        </span>
      </div>
      <div className="gg-file-name" title={data.filePath ?? data.label}>{data.label}</div>
      {data.filePath && data.filePath !== data.label && (
        <div className="gg-file-path" title={data.filePath}>{data.filePath}</div>
      )}
      <div className="gg-file-meta">
        <span>{data.count ?? 0} finding{data.count === 1 ? '' : 's'}</span>
        {(data.fixedCount ?? 0) > 0 && <span style={{ color: '#4ade80' }}>{data.fixedCount} fixed</span>}
      </div>
      <Handle type="source" position={Position.Right} id="out" className="gg-handle" />
    </div>
  );
}

function FindingNodeView({ data }: NodeProps<FlowNode>) {
  const sev = data.severity ?? 'low';
  const [ruleId] = data.label.split(' ');
  const stColor = statusColor(data.status);
  return (
    <div
      className={`gg-node gg-finding ${data.dim ? 'gg-node-dim' : ''} ${data.selected ? 'gg-node-selected' : ''}`}
      style={{ borderLeftColor: stColor }}
    >
      <Handle type="target" position={Position.Left} id="in" className="gg-handle" />
      <div className="gg-finding-head">
        <span className={`gg-sev gg-sev-${sev}`} title={`Severity: ${sev}`} />
        <span className="gg-finding-rule">{ruleId}</span>
        {data.line ? <span className="gg-finding-line">L{data.line}</span> : null}
        <span className="gg-finding-badge" style={{ color: stColor, borderColor: `${stColor}44`, background: `${stColor}14` }}>
          {statusShort(data.status)}
        </span>
      </div>
      {data.subtitle && (
        <div className="gg-finding-sub" title={data.subtitle}>{data.subtitle}</div>
      )}
      <Handle type="source" position={Position.Right} id="out" className="gg-handle" />
    </div>
  );
}

function ChainNodeView({ data }: NodeProps<FlowNode>) {
  const stColor = statusColor(data.status);
  return (
    <div
      className={`gg-node gg-chain ${data.dim ? 'gg-node-dim' : ''} ${data.selected ? 'gg-node-selected' : ''}`}
      style={{ borderLeftColor: stColor }}
    >
      <Handle type="target" position={Position.Left} id="in" className="gg-handle" />
      <div className="gg-chain-top">
        <span className="gg-chain-id" style={{ color: stColor }}>{data.label}</span>
        <span className="gg-finding-badge" style={{ color: stColor, borderColor: `${stColor}44`, background: `${stColor}14` }}>
          {statusShort(data.status)}
        </span>
      </div>
      {data.subtitle && <div className="gg-chain-title">{data.subtitle}</div>}
      {data.meta && <div className="gg-chain-status">{data.meta}</div>}
      <Handle type="source" position={Position.Right} id="out" className="gg-handle" />
    </div>
  );
}

const nodeTypes = {
  ggFile: FileNodeView,
  ggFinding: FindingNodeView,
  ggChain: ChainNodeView,
};

interface BuiltGraph {
  nodes: FlowNode[];
  edges: Edge[];
  visibleFileCount: number;
  visibleFindingCount: number;
  visibleChainCount: number;
}

function buildLayout(
  rawNodes: GraphNodeData[],
  rawEdges: GraphEdgeData[],
  selectedId: string | null,
  statusFilter: StatusFilter,
  search: string,
  showLabels: boolean,
  findingById: Map<string, Finding>,
  chainById: Map<string, CrossFileChain>
): BuiltGraph {
  const q = search.trim().toLowerCase();

  const fileNodes = rawNodes.filter((n) => ['workflow', 'dockerfile', 'compose'].includes(n.kind));
  const allFindingNodes = rawNodes.filter((n) => n.kind === 'finding');
  const chainNodes = rawNodes.filter((n) => n.kind === 'chain');

  const findingNodes = allFindingNodes.filter((fn) => {
    if (statusFilter !== 'all' && fn.status !== statusFilter) return false;
    if (!q) return true;
    const real = findingById.get(fn.id.slice('finding:'.length));
    const hay = `${fn.label} ${fn.filePath ?? ''} ${real?.title ?? ''} ${real?.ruleId ?? ''}`.toLowerCase();
    return hay.includes(q);
  });

  const visibleFindingIds = new Set(findingNodes.map((f) => f.id));
  const visibleChainNodes = chainNodes.filter((c) => {
    if (!q) return true;
    const real = chainById.get(c.id.slice('chain:'.length));
    return `${c.label} ${real?.title ?? ''} ${real?.explanation ?? ''}`.toLowerCase().includes(q);
  });

  const findingsByFile = new Map<string, GraphNodeData[]>();
  const allCountsByFile = new Map<string, { total: number; fixed: number }>();
  for (const f of allFindingNodes) {
    const k = f.filePath ?? '';
    const entry = allCountsByFile.get(k) ?? { total: 0, fixed: 0 };
    entry.total += 1;
    if (f.status === 'fixed_verified') entry.fixed += 1;
    allCountsByFile.set(k, entry);
  }
  for (const f of findingNodes) {
    const k = f.filePath ?? '';
    const list = findingsByFile.get(k) ?? [];
    list.push(f);
    findingsByFile.set(k, list);
  }
  for (const list of findingsByFile.values()) {
    list.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  }

  // Adjacency for 1-hop click highlight
  const adjacent = new Set<string>();
  if (selectedId) {
    adjacent.add(selectedId);
    for (const e of rawEdges) {
      if (e.source === selectedId) adjacent.add(e.target);
      if (e.target === selectedId) adjacent.add(e.source);
    }
  }
  const isDim = (id: string) => selectedId !== null && !adjacent.has(id);

  const nodes: FlowNode[] = [];
  const ROW_H = 74;
  const FILE_GAP = 32;
  let y = 32;

  for (const file of fileNodes) {
    const myFindings = findingsByFile.get(file.filePath ?? '') ?? [];
    const bandH = Math.max(96, myFindings.length * ROW_H + 12);
    const fileCenterY = y + (bandH - 86) / 2;
    const stats = allCountsByFile.get(file.filePath ?? '') ?? { total: 0, fixed: 0 };

    nodes.push({
      id: file.id,
      type: 'ggFile',
      position: { x: 24, y: fileCenterY },
      draggable: false,
      data: {
        label: file.label,
        filePath: file.filePath,
        kind: file.kind,
        status: file.status,
        count: stats.total,
        fixedCount: stats.fixed,
        dim: isDim(file.id),
        selected: selectedId === file.id,
      },
    });

    myFindings.forEach((f, idx) => {
      const real = findingById.get(f.id.slice('finding:'.length));
      nodes.push({
        id: f.id,
        type: 'ggFinding',
        position: { x: 340, y: y + idx * ROW_H },
        draggable: false,
        data: {
          label: f.label,
          subtitle: real?.title,
          kind: 'finding',
          severity: f.severity,
          status: f.status,
          filePath: f.filePath,
          line: f.line,
          dim: isDim(f.id),
          selected: selectedId === f.id,
        },
      });
    });

    y += bandH + FILE_GAP;
  }

  visibleChainNodes.forEach((c, idx) => {
    const real = chainById.get(c.id.slice('chain:'.length));
    nodes.push({
      id: c.id,
      type: 'ggChain',
      position: { x: 720, y: 40 + idx * 140 },
      draggable: false,
      data: {
        label: real?.chainId ?? c.label,
        subtitle: real?.title ?? c.label,
        meta: real ? `${real.links.length} linked files · ${real.severity}` : c.severity,
        kind: 'chain',
        status: c.status,
        severity: c.severity,
        dim: isDim(c.id),
        selected: selectedId === c.id,
      },
    });
  });

  const visibleNodeIds = new Set(nodes.map((n) => n.id));
  const nodeById = new Map(rawNodes.map((n) => [n.id, n]));

  const edges: Edge[] = rawEdges
    .filter((e) => visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target))
    .filter((e) => {
      if (e.target.startsWith('finding:') && !visibleFindingIds.has(e.target)) return false;
      return true;
    })
    .map((e) => {
      const target = nodeById.get(e.target);
      const isChainEdge = e.source.startsWith('chain:') || e.target.startsWith('chain:');
      const dimmed = selectedId !== null && e.source !== selectedId && e.target !== selectedId;
      const color = isChainEdge ? '#38bdf8' : statusColor(target?.status);
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: 'out',
        targetHandle: 'in',
        type: isChainEdge ? 'smoothstep' : 'bezier',
        animated: Boolean(e.animated) && !dimmed,
        label: showLabels ? e.label : undefined,
        labelStyle: { fill: '#cbd5e1', fontSize: 10, fontFamily: 'var(--font-mono)' },
        labelBgStyle: { fill: '#12151b', fillOpacity: 0.92 },
        labelBgPadding: [4, 2] as [number, number],
        labelBgBorderRadius: 4,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color,
          width: 15,
          height: 15,
        },
        style: {
          stroke: color,
          strokeWidth: dimmed ? 1 : isChainEdge ? 2.1 : 1.7,
          opacity: dimmed ? 0.14 : 0.92,
        },
      };
    });

  return {
    nodes,
    edges,
    visibleFileCount: fileNodes.length,
    visibleFindingCount: findingNodes.length,
    visibleChainCount: visibleChainNodes.length,
  };
}

interface InnerProps {
  nodes: GraphNodeData[];
  edges: GraphEdgeData[];
  run?: ScanRun;
  onFindingClick?: (findingId: string) => void;
  onPreviewFile?: (path: string) => void;
}

function BlastRadiusInner({ nodes: rawNodes, edges: rawEdges, run, onFindingClick, onPreviewFile }: InnerProps) {
  const { fitView } = useReactFlow();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [showMiniMap, setShowMiniMap] = useState(false);
  const [showLabels, setShowLabels] = useState(true);

  const findingById = useMemo(() => {
    const map = new Map<string, Finding>();
    for (const f of run?.findings ?? []) map.set(f.id, f);
    return map;
  }, [run]);

  const chainById = useMemo(() => {
    const map = new Map<string, CrossFileChain>();
    for (const c of run?.chains ?? []) map.set(c.id, c);
    return map;
  }, [run]);

  const graph = useMemo(
    () => buildLayout(rawNodes, rawEdges, selectedId, statusFilter, search, showLabels, findingById, chainById),
    [rawNodes, rawEdges, selectedId, statusFilter, search, showLabels, findingById, chainById]
  );

  const selectedFinding = selectedId?.startsWith('finding:') ? findingById.get(selectedId.slice('finding:'.length)) : undefined;
  const selectedChain = selectedId?.startsWith('chain:') ? chainById.get(selectedId.slice('chain:'.length)) : undefined;
  const selectedFile = selectedId?.startsWith('file:') ? rawNodes.find((n) => n.id === selectedId) : undefined;
  const selectedFileFindings = useMemo(
    () => (selectedFile?.filePath ? (run?.findings ?? []).filter((f) => f.filePath === selectedFile.filePath) : []),
    [selectedFile, run]
  );

  function exportGraphJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      scanId: run?.id ?? null,
      filter: statusFilter,
      nodes: graph.nodes.map((n) => ({ id: n.id, type: n.type, data: n.data })),
      edges: graph.edges.map((e) => ({ id: e.id, source: e.source, target: e.target, label: e.label })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gateloom-graph-${run?.id ?? 'export'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const filterOptions: Array<{ id: StatusFilter; label: string; dot?: string }> = [
    { id: 'all', label: 'All' },
    { id: 'open', label: 'Open', dot: '#f87171' },
    { id: 'fixed_verified', label: 'Fixed', dot: '#4ade80' },
    { id: 'manual_review', label: 'Manual', dot: '#fbbf24' },
    { id: 'suppressed_context', label: 'Context', dot: '#64748b' },
  ];

  return (
    <div className="gg-shell">
      {/* Toolbar */}
      <div className="gg-toolbar">
        <div className="gg-filters" role="tablist" aria-label="Filter findings by status">
          {filterOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`gg-filter-pill ${statusFilter === opt.id ? 'active' : ''}`}
              onClick={() => setStatusFilter(opt.id)}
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
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button type="button" className="gg-search-clear" onClick={() => setSearch('')} aria-label="Clear filter">
              <X size={12} />
            </button>
          )}
        </label>

        <div className="gg-tools">
          <span className="gg-counts">
            {graph.visibleFileCount} files · {graph.visibleFindingCount} findings · {graph.visibleChainCount} chains · {graph.edges.length} edges
          </span>
          <button
            type="button"
            className={`gg-tool-btn ${showLabels ? 'active' : ''}`}
            onClick={() => setShowLabels((v) => !v)}
            title="Toggle edge labels"
          >
            <Tag size={13} />
          </button>
          <button
            type="button"
            className={`gg-tool-btn ${showMiniMap ? 'active' : ''}`}
            onClick={() => setShowMiniMap((v) => !v)}
            title="Toggle minimap"
          >
            <MapIcon size={13} />
          </button>
          <button
            type="button"
            className="gg-tool-btn"
            onClick={() => {
              setSelectedId(null);
              fitView({ padding: 0.2, duration: 240 });
            }}
            title="Fit graph to view"
          >
            <Maximize2 size={13} />
          </button>
          <button
            type="button"
            className="gg-tool-btn"
            onClick={exportGraphJson}
            title="Export graph JSON"
          >
            <Download size={13} />
          </button>
        </div>
      </div>

      {/* Canvas + Inspector Split */}
      <div className={`gg-body ${selectedId ? 'gg-body-split' : ''}`}>
        <div className="gg-wrap">
          <ReactFlow
            nodes={graph.nodes}
            edges={graph.edges}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.22, maxZoom: 1.05 }}
            minZoom={0.25}
            maxZoom={1.75}
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable={false}
            proOptions={{ hideAttribution: true }}
            onNodeClick={(_event, node) => {
              setSelectedId((prev) => (prev === node.id ? null : node.id));
            }}
            onPaneClick={() => setSelectedId(null)}
          >
            <Background variant={BackgroundVariant.Dots} color="#252932" gap={20} size={1.2} />
            <Controls showInteractive={false} position="bottom-left" />
            {showMiniMap && (
              <MiniMap
                pannable
                zoomable
                position="bottom-right"
                style={{ backgroundColor: '#0e1116', width: 156, height: 100 }}
                maskColor="rgba(5, 7, 10, 0.72)"
                nodeBorderRadius={3}
                nodeColor={(n) => statusColor((n.data as FlowNodeData | undefined)?.status)}
              />
            )}
          </ReactFlow>
        </div>

        {selectedId && (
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
              <button type="button" className="gg-ins-close" onClick={() => setSelectedId(null)} aria-label="Close inspector">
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
                {onPreviewFile && selectedFile.filePath && (
                  <button type="button" className="btn" onClick={() => onPreviewFile(selectedFile.filePath!)}>
                    <Eye size={12} /> Preview file
                  </button>
                )}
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
                        onClick={() => setSelectedId(`finding:${f.id}`)}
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
        )}
      </div>

      {/* Footer legend */}
      <div className="gg-legend">
        <span><i style={{ background: '#f87171' }} /> open</span>
        <span><i style={{ background: '#4ade80' }} /> verified fix</span>
        <span><i style={{ background: '#fbbf24' }} /> manual review</span>
        <span><i style={{ background: '#64748b' }} /> context exception</span>
        <span><i style={{ background: '#38bdf8' }} /> cross-file chain</span>
        <span className="gg-legend-hint">Click any node to inspect details &amp; highlight connected edges</span>
      </div>
    </div>
  );
}

export function BlastRadiusGraph(props: InnerProps) {
  return (
    <ReactFlowProvider>
      <BlastRadiusInner {...props} />
    </ReactFlowProvider>
  );
}
