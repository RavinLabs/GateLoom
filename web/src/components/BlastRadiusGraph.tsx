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
  if (n.kind === 'workflow') return { bg: '#172554', border: '#60a5fa' };
  if (n.kind === 'dockerfile') return { bg: '#164e63', border: '#22d3ee' };
  if (n.kind === 'compose') return { bg: '#312e81', border: '#818cf8' };
  if (n.kind === 'chain') {
    if (n.status === 'mitigated_verified') return { bg: '#064e3b', border: '#34d399' };
    return { bg: '#450a0a', border: '#f87171' };
  }
  if (n.status === 'fixed_verified') return { bg: '#064e3b', border: '#34d399' };
  if (n.status === 'suppressed_context') return { bg: '#1e293b', border: '#94a3b8' };
  if (n.status === 'manual_review') return { bg: '#451a03', border: '#fbbf24' };
  return { bg: '#3f1d1d', border: '#fb7185' };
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
      style: { stroke: e.label === 'verified_fix' ? '#34d399' : e.label === 'ctx_allow' ? '#64748b' : '#f87171', strokeWidth: 1.5 },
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
