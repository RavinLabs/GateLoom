import { Bot } from 'lucide-react';
import type { AgentRecord } from '../api.ts';

function depthOf(agent: AgentRecord, byId: Map<string, AgentRecord>): number {
  let depth = 0;
  let current = agent.parentId ? byId.get(agent.parentId) : undefined;
  while (current) {
    depth++;
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return depth;
}

function statusBadge(status: AgentRecord['status']): string {
  if (status === 'completed') return 'badge-green';
  if (status === 'failed') return 'badge-red';
  return 'badge-amber';
}

export function AgentSwarmPanel({ agents }: { agents: AgentRecord[] }) {
  const byId = new Map(agents.map((a) => [a.id, a]));
  const failed = agents.filter((a) => a.status === 'failed').length;

  return (
    <section className="card">
      <h2><Bot size={18} /> Agent Swarm ({agents.length} agents{failed > 0 ? `, ${failed} failed (isolated)` : ''})</h2>
      <div className="audit-list">
        {agents.map((a) => (
          <div key={a.id} className="audit-item" style={{ paddingLeft: `${9 + depthOf(a, byId) * 18}px` }}>
            <span className={`badge ${statusBadge(a.status)}`}>{a.status}</span>
            <code>{a.name}</code>
            <span className="audit-msg">{a.summary}</span>
            {a.durationMs !== undefined && <span className="hash">{a.durationMs < 1 ? '<1ms' : `${a.durationMs}ms`}</span>}
          </div>
        ))}
      </div>
    </section>
  );
}
