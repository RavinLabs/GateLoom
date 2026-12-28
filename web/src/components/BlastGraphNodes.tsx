import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
export type StatusFilter = 'all' | 'open' | 'fixed_verified' | 'manual_review' | 'suppressed_context';
export type FlowNodeData = {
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
export type FlowNode = Node<FlowNodeData>;
export function statusColor(status?: string): string {
  if (status === 'fixed_verified' || status === 'mitigated_verified' || status === 'valid') return '#4ade80';
  if (status === 'manual_review' || status === 'partial') return '#fbbf24';
  if (status === 'suppressed_context') return '#64748b';
  return '#f87171';
}
export function statusShort(status?: string): string {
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
export function FileNodeView({ data }: NodeProps<FlowNode>) {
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
export function FindingNodeView({ data }: NodeProps<FlowNode>) {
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
export function ChainNodeView({ data }: NodeProps<FlowNode>) {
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
export const nodeTypes = {
  ggFile: FileNodeView,
  ggFinding: FindingNodeView,
  ggChain: ChainNodeView,
};
