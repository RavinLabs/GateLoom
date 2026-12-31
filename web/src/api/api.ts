import type { Finding, CrossFileChain, GraphNodeData, GraphEdgeData, PatchAttempt, AuditEvent, AgentRecord, ScanRun, ScanListItem, GitHubUser, GitHubRepoSummary, ComposerResponse, WorkspaceTreeNode, SavedWorkspace, GhRepoSummary, GitHubPullRequest, GitHubWorkflow, GitHubWorkflowRun, GitHubContributionDay, GitHubActivity, OverviewTrendPoint, OverviewStats, DiscoveredModel } from './apiTypes.ts';
export type { Finding, CrossFileChain, GraphNodeData, GraphEdgeData, PatchAttempt, AuditEvent, AgentRecord, ScanRun, ScanListItem, GitHubUser, GitHubRepoSummary, ComposerResponse, WorkspaceTreeNode, SavedWorkspace, GhRepoSummary, GitHubPullRequest, GitHubWorkflow, GitHubWorkflowRun, GitHubContributionDay, GitHubActivity, OverviewTrendPoint, OverviewStats, DiscoveredModel } from './apiTypes.ts';
function authHeaders(): Record<string, string> {
  try {
    const token = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('gateloom-session-token') : null;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}
export async function fetchHealth(): Promise<{
  ok: boolean;
  llmMode: string;
  llmModel?: string;
  llmContextWindowTokens?: number;
  llmContextWindowSource?: 'server-configured' | 'not-reported';
  version?: string;
}> {
  const res = await fetch('/api/health');
  return res.json();
}
export async function fetchScans(): Promise<ScanListItem[]> {
  const headers = authHeaders();
  const res = await fetch('/api/scans', Object.keys(headers).length ? { headers } : undefined);
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data) ? (data as ScanListItem[]) : [];
}
export async function fetchScan(id: string): Promise<ScanRun> {
  const headers = authHeaders();
  const res = await fetch(`/api/scans/${id}`, Object.keys(headers).length ? { headers } : undefined);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}
export async function validateGitHubToken(token: string): Promise<GitHubUser> {
  const res = await fetch('/api/github/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data.user as GitHubUser;
}
export async function listGitHubRepos(token: string): Promise<GitHubRepoSummary[]> {
  const res = await fetch('/api/github/repos', { headers: { 'x-gateloom-github-token': token } });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data.repos as GitHubRepoSummary[];
}
export async function discoverLlmModels(baseUrl: string, apiKey: string): Promise<DiscoveredModel[]> {
  const res = await fetch('/api/llm/models', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ baseUrl, apiKey: apiKey || undefined }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return Array.isArray(data.models) ? (data.models as DiscoveredModel[]) : [];
}
export async function testLlmConnection(baseUrl: string, apiKey: string): Promise<{ modelCount: number }> {
  const res = await fetch('/api/llm/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ baseUrl, apiKey: apiKey || undefined }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data as { modelCount: number };
}
export async function clearScans(): Promise<number> {
  const headers = authHeaders();
  const res = await fetch('/api/scans', { method: 'DELETE', ...(Object.keys(headers).length ? { headers } : {}) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data.removed as number;
}
export async function deleteScan(id: string): Promise<void> {
  const headers = authHeaders();
  const res = await fetch(`/api/scans/${id}`, { method: 'DELETE', ...(Object.keys(headers).length ? { headers } : {}) });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error ?? `HTTP ${res.status}`);
  }
}
export async function postComposer(
  message: string,
  opts?: { githubToken?: string; llm?: unknown; sessionId?: string }
): Promise<ComposerResponse> {
  const res = await fetch('/api/composer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, githubToken: opts?.githubToken, llm: opts?.llm, sessionId: opts?.sessionId }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data as ComposerResponse;
}
export interface ComposerStreamEvent {
  event: string;
  data: Record<string, unknown>;
}
export async function respondComposerPermission(
  id: string,
  decision: 'allow' | 'always' | 'deny' | 'full'
): Promise<void> {
  const res = await fetch('/api/composer/permission', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, decision }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error ?? `HTTP ${res.status}`);
  }
}
export async function respondComposerQuestion(
  id: string,
  answer: { selected?: string[]; custom?: string; skipped?: boolean },
): Promise<void> {
  const res = await fetch('/api/composer/question', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, ...answer }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error ?? `HTTP ${res.status}`);
  }
}
export interface ComposerWorkspaceContext {
  mode: 'github' | 'local';
  localPath?: string;
  linkedRepo?: string;
  branch?: string;
  dirty?: boolean;
}
export async function streamComposer(
  message: string,
  opts: {
    githubToken?: string;
    llm?: unknown;
    sessionId?: string;
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
    workspaceContext?: ComposerWorkspaceContext;
    approvalMode?: 'ask' | 'auto' | 'full';
    signal?: AbortSignal;
  },
  onEvent: (ev: ComposerStreamEvent) => void
): Promise<void> {
  const res = await fetch('/api/composer/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      githubToken: opts.githubToken,
      llm: opts.llm,
      sessionId: opts.sessionId,
      history: opts.history,
      workspaceContext: opts.workspaceContext,
      approvalMode: opts.approvalMode,
    }),
    signal: opts.signal,
  });
  if (!res.ok || !res.body) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error ?? `HTTP ${res.status}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  let curEvent = 'message';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const blocks = buf.split('\n\n');
    buf = blocks.pop() ?? '';
    for (const block of blocks) {
      let evName = curEvent;
      let dataLine = '';
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) evName = line.slice(6).trim();
        else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
      }
      if (!dataLine) continue;
      try {
        onEvent({ event: evName, data: JSON.parse(dataLine) as Record<string, unknown> });
      } catch {
        // ignore malformed chunk
      }
      curEvent = 'message';
    }
  }
}
export async function fetchGhStatus(): Promise<{ available: boolean; authenticated: boolean; login?: string; detail: string }> {
  const res = await fetch('/api/github/gh-status');
  return res.json();
}
export interface WorkspaceGitRemote {
  isGit: boolean;
  root: string;
  remoteUrl: string | null;
  githubSlug: string | null;
  branch: string | null;
  dirty?: boolean;
  ghLogin?: string | null;
  accountMatches?: boolean | null;
}
export async function fetchWorkspaceGitRemote(root: string): Promise<WorkspaceGitRemote> {
  const res = await fetch(`/api/workspace/git-remote?root=${encodeURIComponent(root)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data as WorkspaceGitRemote;
}
export async function fetchWorkspaceStatus(): Promise<{ localEnabled: boolean; defaultRoot?: string; projects?: SavedWorkspace[] }> {
  const res = await fetch('/api/workspace/status');
  return res.json();
}
export async function addWorkspaceProject(folderPath: string, title?: string): Promise<{ project: SavedWorkspace; projects: SavedWorkspace[] }> {
  const res = await fetch('/api/workspace/projects', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: folderPath, title }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}
export async function removeWorkspaceProject(id: string): Promise<SavedWorkspace[]> {
  const res = await fetch(`/api/workspace/projects/${encodeURIComponent(id)}`, { method: 'DELETE' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data.projects as SavedWorkspace[];
}
export async function fetchWorkspaceTree(root: string, depth = 3): Promise<{ root: string; truncated: boolean; entries: number; tree: WorkspaceTreeNode[] }> {
  const res = await fetch(`/api/workspace/tree?root=${encodeURIComponent(root)}&depth=${depth}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}
export async function fetchWorkspaceFile(root: string, relPath: string): Promise<{ root: string; path: string; size: number; lines: number; content: string; encoding?: 'utf8' | 'base64'; mimeType?: string; binary?: boolean }> {
  const res = await fetch(`/api/workspace/file?root=${encodeURIComponent(root)}&path=${encodeURIComponent(relPath)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}
export async function startGhLogin(): Promise<{ started: boolean; url?: string; code?: string; detail: string }> {
  const res = await fetch('/api/github/gh-login/start', { method: 'POST' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}
export async function fetchGhRepos(): Promise<GhRepoSummary[]> {
  const res = await fetch('/api/github/gh-repos');
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data.repos as GhRepoSummary[];
}
export async function runScan(payload: {
  repoUrl?: string;
  files?: Array<{ path: string; content: string }>;
  localPath?: string;
  githubToken?: string;
  llm?: unknown;
  sessionId?: string;
  useGhCli?: boolean;
}): Promise<ScanRun> {
  const res = await fetch('/api/scans', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}
function ghHeaders(): Record<string, string> {
  const token = sessionStorage.getItem('gateloom-github-token') ?? '';
  return token ? { 'x-gateloom-github-token': token } : {};
}
export async function fetchGitHubPulls(repo: string, state: 'open' | 'closed' | 'all' = 'open'): Promise<GitHubPullRequest[]> {
  const res = await fetch(`/api/github/pulls?repo=${encodeURIComponent(repo)}&state=${state}`, { headers: ghHeaders() });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data.pulls as GitHubPullRequest[];
}
export async function fetchGitHubWorkflows(repo: string): Promise<GitHubWorkflow[]> {
  const res = await fetch(`/api/github/actions/workflows?repo=${encodeURIComponent(repo)}`, { headers: ghHeaders() });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data.workflows as GitHubWorkflow[];
}
export async function fetchGitHubWorkflowRuns(repo: string): Promise<GitHubWorkflowRun[]> {
  const res = await fetch(`/api/github/actions/runs?repo=${encodeURIComponent(repo)}`, { headers: ghHeaders() });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data.runs as GitHubWorkflowRun[];
}
export async function rerunGitHubAction(repo: string, runId: number): Promise<void> {
  const res = await fetch(`/api/github/actions/runs/${runId}/rerun`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...ghHeaders() },
    body: JSON.stringify({ repo }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
}
export async function dispatchGitHubWorkflow(repo: string, workflowId: string | number, ref = 'main'): Promise<void> {
  const res = await fetch('/api/github/actions/dispatch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...ghHeaders() },
    body: JSON.stringify({ repo, workflowId, ref }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
}
export async function fetchGitHubActivity(): Promise<GitHubActivity> {
  const res = await fetch('/api/github/activity', {
    credentials: 'include',
    headers: { ...authHeaders(), ...ghHeaders() },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data as GitHubActivity;
}
export async function fetchOverviewStats(): Promise<OverviewStats> {
  const res = await fetch('/api/overview/stats');
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data as OverviewStats;
}
