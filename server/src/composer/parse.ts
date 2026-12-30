import type { LlmProvider } from '../providers/provider.js';
export type ComposerIntentKind =
  | 'github_connect'
  | 'list_prs'
  | 'list_actions'
  | 'rerun_action'
  | 'dispatch_workflow'
  | 'scan_repo'
  | 'scan_local'
  | 'history'
  | 'show_scan'
  | 'explain'
  | 'export'
  | 'doctor'
  | 'status'
  | 'help'
  | 'unknown';
export interface ComposerIntent {
  kind: ComposerIntentKind;
  repoUrl?: string;
  localPath?: string;
  scanId?: string;
  query?: string;
  exportKind?: 'diff' | 'audit';
  via: 'rules' | 'llm';
}
const GITHUB_URL_RE = /https:\/\/github\.com\/[\w.-]+\/[\w.-]+/;
const WIN_PATH_RE = /[A-Za-z]:\\[^\s"']+/;
const POSIX_PATH_RE = /(?<![\w.-])(?:\/[\w.\-]+)+\/?|~\/[\w.\-/]*/;
const SCAN_ID_RE = /\b(scan\s+)?([a-f0-9]{8})\b/;
const CHAIN_OR_RULE_RE = /\b(CF-\d{3}|GH-\d{3}|DF-\d{3}|DC-\d{3})\b/i;
function extractLocalPath(message: string): string | undefined {
  const win = message.match(WIN_PATH_RE);
  if (win) return win[0].replace(/[.,)]$/, '');
  const quoted = message.match(/`([^`]+)`/)?.[1];
  const candidate = quoted ?? message.match(POSIX_PATH_RE)?.[0];
  if (!candidate) return undefined;
  // Only treat it as a path when the message is talking about scanning/checking a workspace.
  if (!/\b(scan|check|run|analyze|analyse|inspect)\b/i.test(message) && !candidate.startsWith('./') && !candidate.startsWith('/')) {
    return undefined;
  }
  return candidate.replace(/[.,)]$/, '');
}
/** Deterministic natural-language intent parser. No model required. */
export function parseIntentDeterministic(message: string): ComposerIntent {
  const text = message.trim();
  const lower = text.toLowerCase();
  if (!text || /^(help|what can you do|commands|\?)$/i.test(text)) {
    return { kind: 'help', via: 'rules' };
  }
  const repoUrl = text.match(GITHUB_URL_RE)?.[0];
  const rawSlug = repoUrl ? undefined : text.match(/(?<![/\\\w.-])([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)(?![/\w.-])/)?.[1];
  const repoSlug = repoUrl ?? rawSlug;
  const localPath = repoUrl ? undefined : extractLocalPath(text);
  const effectiveRepoSlug = localPath ? undefined : repoSlug;
  const effectiveRepoUrl = repoUrl ?? (effectiveRepoSlug ? `https://github.com/${effectiveRepoSlug}` : undefined);
  const wantsScan = /\b(scan|check|run|analyze|analyse|inspect|test)\b/i.test(text);
  if (/\b(rerun|re-run)\b/i.test(text) && /\b(action|run|workflow)\b/i.test(text)) {
    const runId = text.match(/\b(\d{6,})\b/)?.[1];
    return { kind: 'rerun_action', repoUrl: repoSlug, query: runId, via: 'rules' };
  }
  if (/\b(dispatch|trigger|start)\b/i.test(text) && /\b(workflow|action)\b/i.test(text)) {
    const wfFile = text.match(/([\w.-]+\.ya?ml)\b/i)?.[1];
    return { kind: 'dispatch_workflow', repoUrl: repoSlug, query: wfFile, via: 'rules' };
  }
  if (/\b(pr|prs|pull request|pull requests)\b/i.test(text) && /\b(list|show|get|open|check|read|all|my)\b/i.test(text)) {
    return { kind: 'list_prs', repoUrl: repoSlug, via: 'rules' };
  }
  if (/\b(action|actions|workflow runs?|ci runs?)\b/i.test(text) && /\b(list|show|get|check|status|read|all|recent)\b/i.test(text)) {
    return { kind: 'list_actions', repoUrl: repoSlug, via: 'rules' };
  }
  if (wantsScan && effectiveRepoUrl) return { kind: 'scan_repo', repoUrl: effectiveRepoUrl, via: 'rules' };
  if (wantsScan && localPath) return { kind: 'scan_local', localPath, via: 'rules' };
  if (/\bexport\b.*\b(diff|audit)\b/i.test(text) || /\bdownload\b.*\b(diff|audit)\b/i.test(text)) {
    const scanId = text.match(SCAN_ID_RE)?.[2];
    return {
      kind: 'export',
      exportKind: /\baudit\b/i.test(text) ? 'audit' : 'diff',
      scanId,
      via: 'rules',
    };
  }
  if (/\b(explain|why|what is|details?)\b/i.test(text)) {
    const query = text.match(CHAIN_OR_RULE_RE)?.[1]?.toUpperCase();
    return { kind: 'explain', query, via: 'rules' };
  }
  if (/\b(show|open|view|details of)\b/i.test(text) && (text.match(SCAN_ID_RE) || /\blast\b/i.test(text))) {
    return { kind: 'show_scan', scanId: text.match(SCAN_ID_RE)?.[2], via: 'rules' };
  }
  if (/\b(history|previous scans|past scans|list scans)\b/i.test(text)) {
    return { kind: 'history', via: 'rules' };
  }
  if (/\b(connect|login|log in|sign in)\b.*\bgithub\b|\bgithub\b.*\b(connect|login)\b/i.test(text)) {
    return { kind: 'github_connect', via: 'rules' };
  }
  if (/\b(doctor|health|status of (the )?(server|system|provider))|gh auth|github cli\b/i.test(text)) {
    return { kind: 'doctor', via: 'rules' };
  }
  if (/\b(findings|what did you find|results|summary)\b/i.test(text)) {
    return { kind: 'status', via: 'rules' };
  }
  if (wantsScan) {
    // Scan verb but no target found — workspace context from the UI fills this in.
    return { kind: effectiveRepoUrl ? 'scan_repo' : 'scan_local', repoUrl: effectiveRepoUrl, localPath, via: 'rules' };
  }
  return { kind: 'unknown', via: 'rules' };
}
const LLM_SYSTEM =
  'Classify the user request for the GateLoom security scanner app. Respond with JSON only: {"kind":"github_connect|scan_repo|scan_local|history|show_scan|explain|export|doctor|status|help|unknown","repoUrl":string|null,"localPath":string|null,"scanId":string|null,"query":string|null,"exportKind":"diff"|"audit"|null}. Use nulls when absent.';
function sanitizeLlmIntent(raw: string, fallback: ComposerIntent): ComposerIntent {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const kinds: ComposerIntentKind[] = [
      'github_connect', 'scan_repo', 'scan_local', 'history', 'show_scan', 'explain', 'export', 'doctor', 'status', 'help', 'unknown',
    ];
    const kind = kinds.includes(parsed.kind as ComposerIntentKind) ? (parsed.kind as ComposerIntentKind) : fallback.kind;
    // Deterministic entity extraction always wins for safety (URLs/paths/ids in the raw text).
    return {
      kind,
      repoUrl: fallback.repoUrl ?? (typeof parsed.repoUrl === 'string' ? parsed.repoUrl : undefined),
      localPath: fallback.localPath ?? (typeof parsed.localPath === 'string' ? parsed.localPath : undefined),
      scanId: fallback.scanId ?? (typeof parsed.scanId === 'string' ? parsed.scanId : undefined),
      query: fallback.query ?? (typeof parsed.query === 'string' ? parsed.query : undefined),
      exportKind: parsed.exportKind === 'audit' || parsed.exportKind === 'diff' ? parsed.exportKind : fallback.exportKind,
      via: 'llm',
    };
  } catch {
    return fallback;
  }
}
/**
 * Parses a composer message into an intent. Deterministic rules first;
 * when a live LLM provider is configured and rules find nothing actionable,
 * the model classifies (validated, deterministic entities still win).
 */
export async function parseComposerIntent(
  message: string,
  provider?: LlmProvider
): Promise<ComposerIntent> {
  const deterministic = parseIntentDeterministic(message);
  const actionable: ComposerIntentKind[] = [
    'github_connect',
    'list_prs',
    'list_actions',
    'rerun_action',
    'dispatch_workflow',
    'scan_repo',
    'scan_local',
    'history',
    'show_scan',
    'explain',
    'export',
    'doctor',
    'status',
    'help',
  ];
  if (actionable.includes(deterministic.kind)) return deterministic;
  if (!provider) return deterministic;
  const text = await provider.complete({ task: 'advisor', system: LLM_SYSTEM, user: message });
  if (!text) return deterministic;
  return sanitizeLlmIntent(text, deterministic);
}
