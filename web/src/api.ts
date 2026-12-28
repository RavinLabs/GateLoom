export interface Finding {
  id: string;
  ruleId: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  filePath: string;
  line: number;
  snippet: string;
  title: string;
  description: string;
  status: 'open' | 'suppressed_context' | 'fixed_verified' | 'manual_review';
  contextNote?: string;
  remediationHint: string;
}

export interface CrossFileChain {
  id: string;
  chainId: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  title: string;
  whyCrossFileMatters: string;
  explanation: string;
  relatedFindingIds: string[];
  links: Array<{ filePath: string; line: number; snippet: string; role: string; label: string }>;
  status: 'active' | 'mitigated_verified' | 'partial';
}

export interface GraphNodeData {
  id: string;
  label: string;
  kind: string;
  severity?: string;
  status?: string;
  filePath?: string;
  line?: number;
}

export interface GraphEdgeData {
  id: string;
  source: string;
  target: string;
  label: string;
  severity?: string;
  animated?: boolean;
}

export interface PatchAttempt {
  id: string;
  filePath: string;
  attemptNo: number;
  source: string;
  targetedRuleIds: string[];
  summary: string;
  parseOk: boolean;
  parseError?: string;
  clearedRuleIds: string[];
  remainingRuleIds: string[];
  newRegressionRuleIds: string[];
  verificationStatus: 'passed' | 'failed_retrying' | 'manual_review';
  unifiedDiff?: string;
}

export interface AuditEvent {
  seq: number;
  timestamp: string;
  stage: string;
  actor: string;
  message: string;
  prevHash: string;
  hash: string;
}

export interface AgentRecord {
  id: string;
  name: string;
  parentId?: string;
  status: 'running' | 'completed' | 'failed';
  startedAt: string;
  completedAt?: string;
  durationMs?: number;
  summary: string;
}

export interface ScanRun {
  id: string;
  sourceType: string;
  sourceRef: string;
  llmMode: string;
  sessionId?: string;
  conversationId?: string;
  createdAt: string;
  files: Array<{ path: string; kind: string; content: string; patchedContent?: string; syntaxValid: boolean }>;
  findings: Finding[];
  chains: CrossFileChain[];
  graph: { nodes: GraphNodeData[]; edges: GraphEdgeData[] };
  patchAttempts: PatchAttempt[];
  agents: AgentRecord[];
  combinedDiff: string;
  auditTrail: AuditEvent[];
  auditChainValid: boolean;
  summary: {
    totalFiles: number;
    totalFindings: number;
    suppressedByContext: number;
    fixedVerified: number;
    manualReview: number;
    openFindings: number;
    crossFileChains: number;
    mitigatedChains: number;
    checksPerformed: string[];
    disclaimer: string;
  };
}

export async function fetchHealth(): Promise<{ ok: boolean; llmMode: string }> {
  const res = await fetch('/api/health');
  return res.json();
}

export interface ScanListItem {
  id: string;
  sourceType: string;
  sourceRef: string;
  llmMode: string;
  sessionId?: string;
  conversationId?: string;
  createdAt: string;
  summary: ScanRun['summary'];
}

export async function fetchScans(): Promise<ScanListItem[]> {
  const res = await fetch('/api/scans');
  return res.json();
}

export async function fetchScan(id: string): Promise<ScanRun> {
  const res = await fetch(`/api/scans/${id}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}

export interface GitHubUser {
  login: string;
  id: number;
  avatarUrl?: string;
}

export interface GitHubRepoSummary {
  fullName: string;
  htmlUrl: string;
  private: boolean;
  description: string | null;
  updatedAt: string;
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

export async function discoverLlmModels(baseUrl: string, apiKey: string): Promise<string[]> {
  const res = await fetch('/api/llm/models', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ baseUrl, apiKey: apiKey || undefined }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return (data.models as Array<{ id: string }>).map((m) => m.id);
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
  const res = await fetch('/api/scans', { method: 'DELETE' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data.removed as number;
}

export async function deleteScan(id: string): Promise<void> {
  const res = await fetch(`/api/scans/${id}`, { method: 'DELETE' });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error ?? `HTTP ${res.status}`);
  }
}

export interface ComposerResponse {
  reply: string;
  intent: { kind: string; via?: string };
  scan?: ScanRun;
  downloadUrl?: string;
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

export async function fetchGhStatus(): Promise<{ available: boolean; authenticated: boolean; login?: string; detail: string }> {
  const res = await fetch('/api/github/gh-status');
  return res.json();
}

export interface WorkspaceTreeNode {
  name: string;
  relPath: string;
  kind: 'dir' | 'file';
  size?: number;
  children?: WorkspaceTreeNode[];
}

export interface SavedWorkspace {
  id: string;
  title: string;
  path: string;
  addedAt: string;
  lastOpenedAt: string;
  available: boolean;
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

export async function fetchWorkspaceFile(root: string, relPath: string): Promise<{ root: string; path: string; size: number; lines: number; content: string }> {
  const res = await fetch(`/api/workspace/file?root=${encodeURIComponent(root)}&path=${encodeURIComponent(relPath)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}

export interface GhRepoSummary {
  fullName: string;
  url: string;
  isPrivate: boolean;
  description: string | null;
  updatedAt: string;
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

export interface GitHubPullRequest {
  number: number;
  title: string;
  state: string;
  user: string;
  headRef: string;
  baseRef: string;
  htmlUrl: string;
  updatedAt: string;
  draft: boolean;
}

export interface GitHubWorkflow {
  id: number;
  name: string;
  path: string;
  state: string;
  htmlUrl: string;
}

export interface GitHubWorkflowRun {
  id: number;
  name: string;
  headBranch: string;
  event: string;
  status: string;
  conclusion: string | null;
  htmlUrl: string;
  createdAt: string;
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

export interface GitHubContributionDay {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface GitHubActivity {
  login: string;
  totalContributions: number;
  from: string;
  to: string;
  weeks: GitHubContributionDay[][];
}

export async function fetchGitHubActivity(): Promise<GitHubActivity> {
  const res = await fetch('/api/github/activity', { headers: ghHeaders() });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data as GitHubActivity;
}

export interface OverviewTrendPoint {
  id: string;
  label: string;
  createdAt: string;
  findings: number;
  fixed: number;
  chains: number;
}

export interface OverviewStats {
  totalScans: number;
  thisMonthScans: number;
  totalFindings: number;
  totalFixed: number;
  totalChains: number;
  totalManual: number;
  monthFindings: number;
  monthFixed: number;
  storageBytes: number;
  maxStoredScans: number;
  mcp: {
    enabled: boolean;
    endpoint: string;
    auth: 'bearer-required' | 'open';
  };
  trend: OverviewTrendPoint[];
}

export async function fetchOverviewStats(): Promise<OverviewStats> {
  const res = await fetch('/api/overview/stats');
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data as OverviewStats;
}
