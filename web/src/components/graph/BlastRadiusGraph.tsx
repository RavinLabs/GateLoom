import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react';
import { RotateCcw, ShieldCheck } from 'lucide-react';
import type { CrossFileChain, Finding, GraphEdgeData, GraphNodeData, ScanRun } from '../../api/api.ts';
import { buildLayout } from './blastGraphLayout.ts';
import { nodeTypes, statusColor, type FlowNodeData, type StatusFilter } from './BlastGraphNodes.tsx';
import { BlastGraphInspector, BlastGraphToolbar } from './BlastGraphPanels.tsx';
import './graph.css';
import './graphNodes.css';
import './graphInspector.css';

interface InnerProps {
  nodes: GraphNodeData[];
  edges: GraphEdgeData[];
  run?: ScanRun | null;
  active?: boolean;
  onFindingClick?: (findingId: string) => void;
  onPreviewFile?: (path: string) => void;
}

function BlastRadiusInner({
  nodes: rawNodes,
  edges: rawEdges,
  run,
  active = true,
  onFindingClick,
  onPreviewFile,
}: InnerProps) {
  const { fitView } = useReactFlow();
  const wrapRef = useRef<HTMLDivElement>(null);
  const prevSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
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
    for (const c of run?.chains ?? []) {
      map.set(c.id, c);
      if (c.chainId) map.set(c.chainId, c);
    }
    return map;
  }, [run]);

  const graph = useMemo(
    () => buildLayout(rawNodes, rawEdges, selectedId, statusFilter, search, showLabels, findingById, chainById),
    [rawNodes, rawEdges, selectedId, statusFilter, search, showLabels, findingById, chainById]
  );

  const totalFindings = useMemo(
    () => rawNodes.filter((n) => n.kind === 'finding').length,
    [rawNodes]
  );

  const hasFilters = statusFilter !== 'all' || search.trim().length > 0;

  const selectedFinding = selectedId?.startsWith('finding:')
    ? findingById.get(selectedId.slice('finding:'.length))
    : undefined;
  const selectedChain = selectedId?.startsWith('chain:')
    ? chainById.get(selectedId.slice('chain:'.length))
    : undefined;
  const selectedFile = selectedId?.startsWith('file:')
    ? rawNodes.find((n) => n.id === selectedId)
    : undefined;
  const selectedFileFindings = useMemo(
    () => (selectedFile?.filePath ? (run?.findings ?? []).filter((f) => f.filePath === selectedFile.filePath) : []),
    [selectedFile, run]
  );

  const doFit = useCallback(
    (duration = 240) => {
      requestAnimationFrame(() => {
        fitView({ padding: 0.24, maxZoom: 1.05, duration });
      });
    },
    [fitView]
  );

  // Refit whenever the tab becomes active (fixes 0x0 hidden mount bug)
  useEffect(() => {
    if (!active) return;
    const t = window.setTimeout(() => doFit(220), 40);
    return () => window.clearTimeout(t);
  }, [active, run?.id, doFit]);

  // Refit when filters, search, or inspector split changes layout bounds
  useEffect(() => {
    if (!active) return;
    const t = window.setTimeout(() => doFit(220), 60);
    return () => window.clearTimeout(t);
  }, [active, statusFilter, search, selectedId, doFit]);

  // ResizeObserver guarantees perfect centering when container transitions 0x0 -> visible or resizes
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (w < 40 || h < 40) return;
      const prev = prevSizeRef.current;
      if (prev.w !== w || prev.h !== h) {
        prevSizeRef.current = { w, h };
        doFit(prev.w === 0 ? 0 : 180);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [doFit]);

  // Keyboard shortcuts: Escape closes inspector, F fits graph
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (e.key === 'Escape' && selectedId) {
        setSelectedId(null);
      } else if (!typing && (e.key === 'f' || e.key === 'F')) {
        doFit(240);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, selectedId, doFit]);

  function clearFilters() {
    setStatusFilter('all');
    setSearch('');
  }

  function exportGraphJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      scanId: run?.id ?? null,
      sourceRef: run?.sourceRef ?? null,
      filter: statusFilter,
      search: search.trim() || null,
      nodes: graph.nodes.map((n) => ({ id: n.id, type: n.type, data: n.data })),
      edges: graph.edges.map((e) => ({ id: e.id, source: e.source, target: e.target, label: e.label })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gateloom-graph-${run?.id ? run.id.slice(0, 8) : 'export'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="gg-shell">
      <BlastGraphToolbar
        statusFilter={statusFilter}
        onStatusFilter={setStatusFilter}
        search={search}
        onSearch={setSearch}
        counts={{
          files: graph.visibleFileCount,
          findings: graph.visibleFindingCount,
          chains: graph.visibleChainCount,
          edges: graph.edges.length,
        }}
        showLabels={showLabels}
        onToggleLabels={() => setShowLabels((v) => !v)}
        showMiniMap={showMiniMap}
        onToggleMiniMap={() => setShowMiniMap((v) => !v)}
        hasFilters={hasFilters}
        onClearFilters={clearFilters}
        onFit={() => {
          setSelectedId(null);
          doFit(240);
        }}
        onExport={exportGraphJson}
      />
      <div className={`gg-body ${selectedId ? 'gg-body-split' : ''}`}>
        <div className="gg-wrap" ref={wrapRef}>
          <ReactFlow
            nodes={graph.nodes}
            edges={graph.edges}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.24, maxZoom: 1.05 }}
            minZoom={0.2}
            maxZoom={1.85}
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

          {!hasFilters && totalFindings === 0 && graph.visibleFileCount > 0 && (
            <div className="gg-canvas-badge">
              <ShieldCheck size={13} />
              <span>Clean scan — no risky cross-file links detected</span>
            </div>
          )}

          {hasFilters && graph.visibleFindingCount === 0 && graph.visibleChainCount === 0 && (
            <div className="gg-canvas-overlay">
              <span>No findings or chains match the active filter.</span>
              <button type="button" className="btn" onClick={clearFilters}>
                <RotateCcw size={12} /> Clear filters
              </button>
            </div>
          )}
        </div>
        {selectedId && (
          <BlastGraphInspector
            selectedFinding={selectedFinding}
            selectedChain={selectedChain}
            selectedFile={selectedFile}
            selectedFileFindings={selectedFileFindings}
            onClose={() => setSelectedId(null)}
            onOpenFinding={onFindingClick}
            onPreviewFile={onPreviewFile}
            onSelectNode={setSelectedId}
          />
        )}
      </div>
      <div className="gg-legend">
        <span><i style={{ background: '#f87171' }} /> open</span>
        <span><i style={{ background: '#4ade80' }} /> verified fix</span>
        <span><i style={{ background: '#fbbf24' }} /> manual review</span>
        <span><i style={{ background: '#64748b' }} /> context exception</span>
        <span><i style={{ background: '#38bdf8' }} /> cross-file chain</span>
        <span className="gg-legend-hint">Click node to inspect · Press F to fit · Esc to close</span>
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
