import crypto from 'node:crypto';

export type PermissionDecision = 'allow' | 'always' | 'deny';

export interface PermissionRequestEvent {
  type: 'permission_request';
  id: string;
  tool: string;
  args: Record<string, unknown>;
}

const MUTATING_TOOLS = new Set([
  'workspace_write_file',
  'workspace_run_command',
  'gateloom_rerun_action',
  'gateloom_dispatch_workflow',
]);

interface PendingEntry {
  resolve: (decision: PermissionDecision) => void;
  timer: NodeJS.Timeout;
  sessionId: string;
  tool: string;
}

const pending = new Map<string, PendingEntry>();
const alwaysAllowed = new Map<string, Set<string>>();

export function requiresPermission(tool: string): boolean {
  return MUTATING_TOOLS.has(tool);
}

export function isAlwaysAllowed(sessionId: string, tool: string): boolean {
  return alwaysAllowed.get(sessionId)?.has(tool) ?? false;
}

export function clearSessionPermissions(sessionId: string): void {
  alwaysAllowed.delete(sessionId);
}

/**
 * Resolves a pending interactive permission prompt (called by POST /api/composer/permission or TUI keypress).
 */
export function resolvePermission(id: string, decision: PermissionDecision): boolean {
  const entry = pending.get(id);
  if (!entry) return false;
  pending.delete(id);
  clearTimeout(entry.timer);
  if (decision === 'always') {
    const set = alwaysAllowed.get(entry.sessionId) ?? new Set<string>();
    set.add(entry.tool);
    alwaysAllowed.set(entry.sessionId, set);
  }
  entry.resolve(decision);
  return true;
}

export function pendingPermissionCount(): number {
  return pending.size;
}

/**
 * Requests user confirmation before executing a mutating tool (write file, run shell, trigger/rerun CI).
 * Resolves immediately if the user previously chose "always" for this tool in this session.
 * Times out safely to "deny".
 */
export function requestPermission(args: {
  sessionId: string;
  tool: string;
  toolArgs: Record<string, unknown>;
  timeoutMs?: number;
  signal?: AbortSignal;
  onRequest: (ev: PermissionRequestEvent) => void;
}): Promise<PermissionDecision> {
  if (!requiresPermission(args.tool)) return Promise.resolve('allow');
  if (isAlwaysAllowed(args.sessionId, args.tool)) return Promise.resolve('allow');
  if (args.signal?.aborted) return Promise.resolve('deny');

  const id = `perm-${crypto.randomUUID().slice(0, 8)}`;
  return new Promise<PermissionDecision>((resolve) => {
    const finish = (decision: PermissionDecision) => {
      if (!pending.has(id)) return;
      pending.delete(id);
      clearTimeout(timer);
      resolve(decision);
    };
    const timer = setTimeout(() => finish('deny'), args.timeoutMs ?? 60_000);
    timer.unref?.();
    args.signal?.addEventListener('abort', () => finish('deny'), { once: true });
    pending.set(id, { resolve, timer, sessionId: args.sessionId, tool: args.tool });
    args.onRequest({ type: 'permission_request', id, tool: args.tool, args: args.toolArgs });
  });
}
