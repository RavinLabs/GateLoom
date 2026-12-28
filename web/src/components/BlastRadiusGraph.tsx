import { useMemo, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react';
import type { CrossFileChain, Finding, GraphEdgeData, GraphNodeData, ScanRun } from '../api.ts';
import { buildLayout, type BuiltGraph } from './blastGraphLayout.ts';
import { nodeTypes, statusColor, type FlowNodeData, type StatusFilter } from './BlastGraphNodes.tsx';
import { BlastGraphInspector, BlastGraphToolbar } from './BlastGraphPanels.tsx';
import './graph.css';
import './graphNodes.css';
import './graphInspector.css';
interface InnerProps {
  nodes: GraphNodeData[];
  edges: GraphEdgeData[];
  run?: ScanRun | null;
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
  return (
    <div className="gg-shell">
      <BlastGraphToolbar
        statusFilter={statusFilter}
        onStatusFilter={setStatusFilter}
        search={search}
        onSearch={setSearch}
        counts={{ files: graph.visibleFileCount, findings: graph.visibleFindingCount, chains: graph.visibleChainCount, edges: graph.edges.length }}
        showLabels={showLabels}
        onToggleLabels={() => setShowLabels((v) => !v)}
        showMiniMap={showMiniMap}
        onToggleMiniMap={() => setShowMiniMap((v) => !v)}
        onFit={() => {
          setSelectedId(null);
          fitView({ padding: 0.2, duration: 240 });
        }}
        onExport={exportGraphJson}
      />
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
