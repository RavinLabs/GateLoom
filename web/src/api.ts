export interface DemoSummary {
  id: string;
  name: string;
  tagline: string;
  fileCount: number;
  files: Array<{ path: string; kind: string }>;
}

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
  createdAt: string;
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

export async function fetchDemos(): Promise<DemoSummary[]> {
  const res = await fetch('/api/demos');
  return res.json();
}

export interface ScanListItem {
  id: string;
  sourceType: string;
  sourceRef: string;
  llmMode: string;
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

export async function runScan(payload: {
  demoId?: string;
  repoUrl?: string;
  files?: Array<{ path: string; content: string }>;
  localPath?: string;
  githubToken?: string;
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
