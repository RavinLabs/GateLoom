import { useMemo } from 'react';
import {
  Background,
  Controls,
  MarkerType,
  ReactFlow,
  type Edge,
  type Node,
} from '@xyflow/react';
import type { GraphEdgeData, GraphNodeData } from '../api.ts';

function nodeColor(n: GraphNodeData): { bg: string; border: string } {
  if (n.kind === 'workflow') return { bg: '#17171a', border: '#71717a' };
  if (n.kind === 'dockerfile') return { bg: '#17171a', border: '#7dd3fc' };
  if (n.kind === 'compose') return { bg: '#17171a', border: '#a5b4fc' };
  if (n.kind === 'chain') {
    if (n.status === 'mitigated_verified') return { bg: 'rgba(74,222,128,0.12)', border: '#4ade80' };
    return { bg: 'rgba(248,113,113,0.12)', border: '#f87171' };
  }
  if (n.status === 'fixed_verified') return { bg: 'rgba(74,222,128,0.12)', border: '#4ade80' };
  if (n.status === 'suppressed_context') return { bg: '#17171a', border: '#52525b' };
  if (n.status === 'manual_review') return { bg: 'rgba(251,191,36,0.12)', border: '#fbbf24' };
  return { bg: 'rgba(248,113,113,0.12)', border: '#f87171' };
}

export function BlastRadiusGraph({
  nodes: rawNodes,
  edges: rawEdges,
  onFindingClick,
}: {
  nodes: GraphNodeData[];
  edges: GraphEdgeData[];
  onFindingClick?: (findingId: string) => void;
}) {
  const { nodes, edges } = useMemo(() => {
    const fileNodes = rawNodes.filter((n) => ['workflow', 'dockerfile', 'compose'].includes(n.kind));
    const chainNodes = rawNodes.filter((n) => n.kind === 'chain');
    const findingNodes = rawNodes.filter((n) => n.kind === 'finding');

    const positioned: Node[] = [];

    fileNodes.forEach((n, idx) => {
      const c = nodeColor(n);
      positioned.push({
        id: n.id,
        position: { x: 40, y: 40 + idx * 145 },
        data: { label: `${n.kind.toUpperCase()}\n${n.label}` },
        style: {
          background: c.bg,
          border: `1.5px solid ${c.border}`,
          color: '#f8fafc',
          borderRadius: 10,
          padding: 10,
          fontSize: 12,
          fontWeight: 600,
          whiteSpace: 'pre-line',
          width: 190,
        },
      });
    });

    chainNodes.forEach((n, idx) => {
      const c = nodeColor(n);
      positioned.push({
        id: n.id,
        position: { x: 310, y: 55 + idx * 125 },
        data: { label: `${n.label}\n[${n.status ?? 'active'}]` },
        style: {
          background: c.bg,
          border: `2px solid ${c.border}`,
          color: '#f8fafc',
          borderRadius: 12,
          padding: 10,
          fontSize: 12,
          fontWeight: 700,
          whiteSpace: 'pre-line',
          width: 215,
        },
      });
    });

    findingNodes.forEach((n, idx) => {
      const c = nodeColor(n);
      positioned.push({
        id: n.id,
        position: { x: 600, y: 20 + idx * 66 },
        data: { label: `${n.label} • ${n.status ?? 'open'}` },
        style: {
          background: c.bg,
          border: `1px solid ${c.border}`,
          color: '#e2e8f0',
          borderRadius: 8,
          padding: '6px 10px',
          fontSize: 11,
          width: 235,
        },
      });
    });

    const flowEdges: Edge[] = rawEdges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.label,
      animated: Boolean(e.animated),
      markerEnd: { type: MarkerType.ArrowClosed, color: '#94a3b8' },
      style: { stroke: e.label === 'verified_fix' ? '#4ade80' : e.label === 'ctx_allow' ? '#52525b' : '#f87171', strokeWidth: 1.5 },
      labelStyle: { fill: '#cbd5e1', fontSize: 10 },
      labelBgStyle: { fill: '#0f172a', fillOpacity: 0.85 },
    }));

    return { nodes: positioned, edges: flowEdges };
  }, [rawNodes, rawEdges]);

  return (
    <div className="graph-box">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        fitView
        proOptions={{ hideAttribution: true }}
        onNodeClick={(_event, node) => {
          if (onFindingClick && node.id.startsWith('finding:')) {
            onFindingClick(node.id.slice('finding:'.length));
          }
        }}
      >
        <Background color="#1e293b" gap={18} />
        <Controls />
      </ReactFlow>
    </div>
  );
}
