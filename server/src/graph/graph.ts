import type { CrossFileChain, Finding, GraphEdge, GraphNode, ScannedFile } from '../types.js';

export function buildBlastRadiusGraph(
  files: ScannedFile[],
  findings: Finding[],
  chains: CrossFileChain[]
): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const nodeIds = new Set<string>();

  const addNode = (node: GraphNode) => {
    if (!nodeIds.has(node.id)) {
      nodeIds.add(node.id);
      nodes.push(node);
    }
  };

  for (const file of files) {
    addNode({
      id: `file:${file.path}`,
      label: file.path.split('/').pop() ?? file.path,
      kind: file.kind,
      filePath: file.path,
      status: file.syntaxValid ? 'valid' : 'syntax_error',
    });
  }

  for (const finding of findings) {
    const fId = `finding:${finding.id}`;
    addNode({
      id: fId,
      label: `${finding.ruleId} (L${finding.line})`,
      kind: 'finding',
      severity: finding.severity,
      status: finding.status,
      filePath: finding.filePath,
      line: finding.line,
    });
    edges.push({
      id: `edge:file-finding:${finding.id}`,
      source: `file:${finding.filePath}`,
      target: fId,
      label: finding.status === 'suppressed_context' ? 'ctx_allow' : finding.status === 'fixed_verified' ? 'verified_fix' : finding.ruleId,
      severity: finding.severity,
      animated: finding.status === 'open',
    });
  }

  for (const chain of chains) {
    const cId = `chain:${chain.id}`;
    addNode({
      id: cId,
      label: `${chain.chainId}: Cross-File Risk`,
      kind: 'chain',
      severity: chain.severity,
      status: chain.status,
    });

    chain.links.forEach((link, idx) => {
      edges.push({
        id: `edge:chain:${chain.id}:${idx}`,
        source: idx === 0 ? `file:${link.filePath}` : cId,
        target: idx === 0 ? cId : `file:${link.filePath}`,
        label: link.role,
        severity: chain.severity,
        animated: chain.status !== 'mitigated_verified',
      });
    });
  }

  return { nodes, edges };
}
