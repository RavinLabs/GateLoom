import type { AuditLog } from '../core/audit.js';
import type { AgentRecord } from '../types.js';
/**
 * Subagent runner used by the supervisor.
 * Each spawn creates a child agent record (parent-linked), emits typed
 * agent/spawned · agent/completed · agent/failed events into the audit log,
 * and isolates failures: a failed child is recorded and rethrown to the
 * supervisor, which decides whether the run continues without it.
 */
export class AgentRunner {
  readonly records: AgentRecord[] = [];
  private counter = 0;
  constructor(private readonly audit: AuditLog) {}
  createRoot(name: string, summary: string): AgentRecord {
    const record: AgentRecord = {
      id: `${name}-${++this.counter}`,
      name,
      role: name.split(':')[0],
      status: 'running',
      startedAt: new Date().toISOString(),
      summary,
    };
    this.records.push(record);
    this.audit.append('agent/spawned', 'supervisor', `${record.id} (${name}) spawned: ${summary}`);
    return record;
  }
  async spawn<T>(
    name: string,
    parentId: string | undefined,
    summary: string,
    fn: () => Promise<T>
  ): Promise<T> {
    const record: AgentRecord = {
      id: `${name}-${++this.counter}`,
      name,
      role: name.split(':')[0],
      parentId,
      status: 'running',
      startedAt: new Date().toISOString(),
      summary,
    };
    this.records.push(record);
    const started = Date.now();
    this.audit.append('agent/spawned', record.id, `${name} spawned by ${parentId ?? 'root'}: ${summary}`);
    try {
      const result = await fn();
      record.status = 'completed';
      record.completedAt = new Date().toISOString();
      record.durationMs = Date.now() - started;
      this.audit.append('agent/completed', record.id, `${name} completed in ${record.durationMs}ms`);
      return result;
    } catch (err) {
      record.status = 'failed';
      record.completedAt = new Date().toISOString();
      record.durationMs = Date.now() - started;
      record.summary = `${summary} — FAILED: ${err instanceof Error ? err.message : String(err)}`;
      this.audit.append('agent/failed', record.id, `${name} failed: ${record.summary}`);
      throw err;
    }
  }
  finishRoot(record: AgentRecord, summary: string): void {
    record.status = 'completed';
    record.completedAt = new Date().toISOString();
    record.durationMs = Date.now() - new Date(record.startedAt).getTime();
    record.summary = summary;
    this.audit.append('agent/completed', record.id, `${record.name} completed: ${summary}`);
  }
}
