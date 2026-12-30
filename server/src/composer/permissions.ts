import crypto from 'node:crypto';

export type PermissionDecision = 'allow' | 'always' | 'deny' | 'full';
export type ApprovalMode = 'ask' | 'auto' | 'full';

export interface PermissionRequestEvent {
  type: 'permission_request';
  id: string;
  tool: string;
  args: Record<string, unknown>;
}

const MUTATING_TOOLS = new Set([
  'workspace_write_file',
  'workspace_run_command',
  'gateloom_github_create_pr',
  'gateloom_github_comment_pr',
  'gateloom_github_pr_gate',
  'gateloom_github_commit_file',
  'gateloom_github_create_branch',
  'gateloom_github_bump_cve_pr',
  'gateloom_rerun_action',
  'gateloom_dispatch_workflow',
  'gateloom_browser_interact',
]);

// High-impact actions that ALWAYS require human confirmation in `auto` mode.
const SERIOUS_TOOLS = new Set([
  'gateloom_github_create_pr',
  'gateloom_github_bump_cve_pr',
  'gateloom_github_comment_pr',
  'gateloom_github_pr_gate',
  'gateloom_github_commit_file',
  'gateloom_github_create_branch',
  'gateloom_dispatch_workflow',
  'gateloom_rerun_action',
]);

const DESTRUCTIVE_CMD_RE =
  /\b(?:rm\s+-[a-zA-Z]*r[a-zA-Z]*f|rm\s+-rf|git\s+push\s+(?:--force|-f)|git\s+reset\s+--hard|git\s+clean\s+-[a-zA-Z]*f|chmod\s+(?:-R\s+)?777|mkfs\.|dd\s+if=|sudo\s+|shutdown|reboot|drop\s+(?:table|database))\b|\bcurl\b[^|]*\|\s*(?:sh|bash)\b|\bwget\b[^|]*\|\s*(?:sh|bash)\b/i;

interface PendingEntry {
  resolve: (decision: PermissionDecision) => void;
  timer: NodeJS.Timeout;
  sessionId: string;
  tool: string;
}

const pending = new Map<string, PendingEntry>();
const alwaysAllowed = new Map<string, Set<string>>();
const fullAccessSessions = new Set<string>();

export function requiresPermission(tool: string): boolean {
  return MUTATING_TOOLS.has(tool);
}

/**
 * Determines whether a tool call requires human-in-the-loop confirmation under `mode`.
 * Hard security guardrails (secret paths, SSRF, linkedRepo) are always enforced separately.
 */
export function shouldRequestPermission(
  tool: string,
  toolArgs: Record<string, unknown>,
  mode: ApprovalMode = 'auto',
): boolean {
  if (!MUTATING_TOOLS.has(tool)) return false;
  if (mode === 'full') return false;
  if (mode === 'ask') return true;
  // `auto` mode: only prompt for genuinely serious / destructive operations.
  if (SERIOUS_TOOLS.has(tool)) return true;
  if (tool === 'workspace_run_command') {
    const cmd = typeof toolArgs.command === 'string' ? toolArgs.command : '';
    if (DESTRUCTIVE_CMD_RE.test(cmd)) return true;
  }
  return false;
}

export function isAlwaysAllowed(sessionId: string, tool: string): boolean {
  return fullAccessSessions.has(sessionId) || (alwaysAllowed.get(sessionId)?.has(tool) ?? false);
}

export function isFullAccessSession(sessionId: string): boolean {
  return fullAccessSessions.has(sessionId);
}

export function clearSessionPermissions(sessionId: string): void {
  alwaysAllowed.delete(sessionId);
  fullAccessSessions.delete(sessionId);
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
  } else if (decision === 'full') {
    fullAccessSessions.add(entry.sessionId);
  }
  entry.resolve(decision);
  return true;
}

export function pendingPermissionCount(): number {
  return pending.size;
}

/**
 * Requests user confirmation before executing a mutating tool under `approvalMode`.
 * - `ask`: prompt for every mutating/edit tool.
 * - `auto`: prompt only for serious / destructive actions.
 * - `full`: no approval prompts (LLM decides freely; hard guardrails still apply).
 */
export function requestPermission(args: {
  sessionId: string;
  tool: string;
  toolArgs: Record<string, unknown>;
  approvalMode?: ApprovalMode;
  timeoutMs?: number;
  signal?: AbortSignal;
  onRequest: (ev: PermissionRequestEvent) => void;
}): Promise<PermissionDecision> {
  const mode = args.approvalMode ?? 'auto';
  if (mode === 'full' || fullAccessSessions.has(args.sessionId)) return Promise.resolve('allow');
  if (!shouldRequestPermission(args.tool, args.toolArgs, mode)) return Promise.resolve('allow');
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
