import { MarkerType, type Edge } from '@xyflow/react';
import type { CrossFileChain, Finding, GraphEdgeData, GraphNodeData, ScanRun } from '../../api/api.ts';
import { statusColor, type FlowNode, type StatusFilter } from './BlastGraphNodes.tsx';
export interface BuiltGraph {
  nodes: FlowNode[];
  edges: Edge[];
  visibleFileCount: number;
  visibleFindingCount: number;
  visibleChainCount: number;
}
export function buildLayout(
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
  const FILE_KINDS = new Set([
    'workflow', 'dockerfile', 'compose',
    'kubernetes', 'iac', 'serverless',
    'supply_chain', 'secrets_headers', 'governance', 'ci_config',
  ]);
  const fileNodes = rawNodes.filter((n) => FILE_KINDS.has(n.kind));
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
  const totalBandH = Math.max(96, y - 32 - FILE_GAP);
  const chainSpacing = 140;
  const totalChainH = visibleChainNodes.length > 0 ? (visibleChainNodes.length - 1) * chainSpacing + 104 : 0;
  const chainStartY = Math.max(32, 32 + (totalBandH - totalChainH) / 2);
  visibleChainNodes.forEach((c, idx) => {
    const real = chainById.get(c.id.slice('chain:'.length));
    nodes.push({
      id: c.id,
      type: 'ggChain',
      position: { x: 720, y: chainStartY + idx * chainSpacing },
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
