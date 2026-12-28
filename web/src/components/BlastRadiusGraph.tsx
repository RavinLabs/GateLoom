import { useMemo, useState } from 'react';
import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import type { GraphEdgeData, GraphNodeData } from '../api.ts';
import './graph.css';

type FlowNode = Node<{ label: string; kind: string; status?: string; severity?: string; dim?: boolean }>;

function statusColor(status?: string): string {
  if (status === 'fixed_verified' || status === 'mitigated_verified') return '#4ade80';
  if (status === 'manual_review' || status === 'partial') return '#fbbf24';
  if (status === 'suppressed_context') return '#52525b';
  return '#f87171';
}

function FileNodeView({ data }: NodeProps<FlowNode>) {
  return (
    <div className={`gg-node gg-file ${data.dim ? 'gg-node-dim' : ''}`}>
      <div className="gg-file-kind">{data.kind}</div>
      <div className="gg-file-name" title={data.label}>{data.label}</div>
      {data.status && <div className="gg-file-meta">{data.status}</div>}
    </div>
  );
}

function FindingNodeView({ data }: NodeProps<FlowNode>) {
  const sev = data.severity ?? 'low';
  const [ruleId, ...rest] = data.label.split(' ');
  const line = rest.join(' ').match(/\(L(\d+)\)/)?.[1];
  return (
    <div className={`gg-node gg-finding ${data.dim ? 'gg-node-dim' : ''}`}>
      <span className={`gg-sev gg-sev-${sev}`} />
      <span className="gg-finding-main">
        <span className="gg-finding-rule">{ruleId}</span>{' '}
        <span className="gg-finding-title">{line ? `line ${line}` : rest.join(' ')}</span>
      </span>
      <span className="gg-finding-status" style={{ color: statusColor(data.status) }}>
        {data.status ?? ''}
      </span>
    </div>
  );
}

function ChainNodeView({ data }: NodeProps<FlowNode>) {
  const ok = data.status === 'mitigated_verified';
  return (
    <div className={`gg-node gg-chain ${ok ? 'gg-chain-ok' : ''} ${data.dim ? 'gg-node-dim' : ''}`}>
      <div className="gg-chain-id" style={{ color: ok ? '#86efac' : '#fca5a5' }}>{data.label}</div>
      <div className="gg-chain-title">{data.kind}</div>
      <div className="gg-chain-status">{data.status}</div>
    </div>
  );
}

const nodeTypes = { ggFile: FileNodeView, ggFinding: FindingNodeView, ggChain: ChainNodeView };

interface Layout {
  nodes: FlowNode[];
  edges: Edge[];
  height: number;
}

function buildLayout(rawNodes: GraphNodeData[], rawEdges: GraphEdgeData[], selectedId: string | null): Layout {
  const fileNodes = rawNodes.filter((n) => ['workflow', 'dockerfile', 'compose'].includes(n.kind));
  const chainNodes = rawNodes.filter((n) => n.kind === 'chain');
  const findingNodes = rawNodes.filter((n) => n.kind === 'finding');

  const findingsByFile = new Map<string, GraphNodeData[]>();
  for (const f of findingNodes) {
    const key = f.filePath ?? '';
    const list = findingsByFile.get(key) ?? [];
    list.push(f);
    findingsByFile.set(key, list);
  }
  for (const list of findingsByFile.values()) list.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));

  // Adjacency for click-highlight (one hop from the selected node).
  const adjacent = new Set<string>();
  if (selectedId) {
    adjacent.add(selectedId);
    for (const e of rawEdges) {
      if (e.source === selectedId) adjacent.add(e.target);
      if (e.target === selectedId) adjacent.add(e.source);
    }
  }
  const dim = (id: string) => selectedId !== null && !adjacent.has(id);

  const nodes: FlowNode[] = [];
  let y = 24;

  for (const file of fileNodes) {
    const myFindings = findingsByFile.get(file.filePath ?? '') ?? [];
    const bandHeight = Math.max(64, myFindings.length * 54 + 18);
    const fy = y + 8;
    nodes.push({
      id: file.id,
      type: 'ggFile',
      position: { x: 24, y: fy },
      draggable: false,
      data: { label: file.label, kind: file.kind, status: file.status, dim: dim(file.id) },
    });
    myFindings.forEach((f, idx) => {
      nodes.push({
        id: f.id,
        type: 'ggFinding',
        position: { x: 300, y: y + 6 + idx * 54 },
        draggable: false,
        data: {
          label: `${f.label}`,
          kind: 'finding',
          severity: f.severity,
          status: f.status,
          dim: dim(f.id),
        },
      });
    });
    y += bandHeight;
  }
  // Findings whose file node is missing (defensive): park them below.
  const orphanFindings = findingNodes.filter((f) => !fileNodes.some((fn) => fn.id === `file:${f.filePath}`));
  for (const f of orphanFindings) {
    nodes.push({
      id: f.id,
      type: 'ggFinding',
      position: { x: 300, y },
      draggable: false,
      data: { label: f.label, kind: 'finding', severity: f.severity, status: f.status, dim: dim(f.id) },
    });
    y += 54;
  }

  chainNodes.forEach((c, idx) => {
    nodes.push({
      id: c.id,
      type: 'ggChain',
      position: { x: 620, y: 40 + idx * 150 },
      draggable: false,
      data: { label: c.label, kind: c.filePath ?? 'cross-file risk', status: c.status, dim: dim(c.id) },
    });
  });

  const totalHeight = Math.max(y + 40, 440, chainNodes.length * 150 + 140);
  const height = Math.min(800, totalHeight);

  const nodeById = new Map(rawNodes.map((n) => [n.id, n]));
  const edges: Edge[] = rawEdges.map((e) => {
    const target = nodeById.get(e.target);
    const isChainEdge = e.source.startsWith('chain:') || e.target.startsWith('chain:');
    const dimmed = selectedId !== null && e.source !== selectedId && e.target !== selectedId;
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      type: 'smoothstep',
      animated: Boolean(e.animated) && !dimmed,
      markerEnd: { type: MarkerType.ArrowClosed, color: isChainEdge ? '#a1a1aa' : statusColor(target?.status) },
      style: {
        stroke: isChainEdge ? '#8b8b93' : statusColor(target?.status),
        strokeWidth: isChainEdge ? 1.6 : 1.3,
        opacity: dimmed ? 0.12 : 0.9,
      },
    };
  });

  return { nodes, edges, height };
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
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const layout = useMemo(
    () => buildLayout(rawNodes, rawEdges, selectedId),
    [rawNodes, rawEdges, selectedId]
  );

  return (
    <>
      <div className="gg-legend">
        <span><i style={{ background: '#f87171' }} /> open</span>
        <span><i style={{ background: '#4ade80' }} /> verified fix</span>
        <span><i style={{ background: '#fbbf24' }} /> manual review</span>
        <span><i style={{ background: '#52525b' }} /> context exception</span>
        <span><i style={{ background: '#8b8b93' }} /> cross-file chain</span>
        <span>click a file or chain to highlight · click a finding to open it</span>
      </div>
      <div className="gg-wrap" style={{ height: layout.height }}>
        <ReactFlow
          nodes={layout.nodes}
          edges={layout.edges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.18, maxZoom: 1 }}
          minZoom={0.25}
          maxZoom={1.6}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          proOptions={{ hideAttribution: true }}
          onNodeClick={(_event, node) => {
            if (node.id.startsWith('finding:')) {
              onFindingClick?.(node.id.slice('finding:'.length));
              return;
            }
            setSelectedId((prev) => (prev === node.id ? null : node.id));
          }}
          onPaneClick={() => setSelectedId(null)}
        >
          <Background color="#26262b" gap={22} size={1} />
          <Controls showInteractive={false} />
          <MiniMap pannable zoomable nodeColor={(n) => {
            const d = (n.data ?? {}) as { status?: string };
            return statusColor(d.status);
          }} />
        </ReactFlow>
      </div>
    </>
  );
}
