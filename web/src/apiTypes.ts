/* Shared API wire types for the GateLoom web client (imported by api.ts and components). */
export type ReasoningControl = 'reasoning_effort' | 'reasoning' | 'thinking_toggle';
export interface DiscoveredModel {
  id: string;
  contextWindowTokens?: number;
  contextWindowSource?: 'provider-reported' | 'runtime-learned' | 'catalog';
  maxOutputTokens?: number;
  inputModalities?: string[];
  outputModalities?: string[];
  supportedParameters?: string[];
  reasoning?: {
    enabled?: boolean;
    supportedEfforts?: string[];
    mandatory?: boolean;
    defaultEnabled?: boolean;
  };
  reasoningSource?: 'provider-reported' | 'catalog';
  tools?: boolean;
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
export type ComposerStepStatus = 'pending' | 'in_progress' | 'done' | 'failed' | 'skipped';
export interface ComposerStepItem {
  title: string;
  status: ComposerStepStatus;
}
export interface ComposerFileChange {
  filePath: string;
  additions: number;
  deletions: number;
  isNew: boolean;
  patch: string;
}
export interface ComposerToolCallRecord {
  id?: string;
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
  running?: boolean;
  durationMs: number;
  summary: string;
  fileChange?: ComposerFileChange;
  cwd?: string;
  exitCode?: number;
}
export type PermissionDecision = 'allow' | 'always' | 'deny' | 'full';
export type ApprovalMode = 'ask' | 'auto' | 'full';
export interface PendingQuestion {
  id: string;
  question: string;
  options: string[];
  multiSelect: boolean;
  recommended?: string;
}
export interface UserQuestionAnswer {
  selected?: string[];
  custom?: string;
  skipped?: boolean;
}
export interface PendingPermission {
  id: string;
  tool: string;
  args: Record<string, unknown>;
}
export interface SubagentRecord {
  subagentId: string;
  parentAgentId?: string;
  role: string;
  task: string;
  status: 'running' | 'completed' | 'failed';
  reasoning: string;
  toolCalls: Array<{ call: ComposerToolCallRecord; output?: string }>;
  parts?: ComposerPart[];
  durationMs?: number;
  summary?: string;
  report?: string;
  usage?: AgentUsage;
}
export type ComposerPart =
  | { type: 'reasoning'; text: string }
  | { type: 'text'; text: string }
  | { type: 'tool'; call: ComposerToolCallRecord; output?: string }
  | { type: 'subagent'; subagent: SubagentRecord };
export interface AgentUsage {
  promptTokens: number;
  completionTokens: number;
  reasoningTokens: number;
  totalTokens: number;
  steps: number;
}
export interface ComposerContextSnapshot {
  requestId: string;
  sessionId?: string;
  model: string;
  contextWindowTokens: number;
  compactionThresholdTokens: number;
  estimatedPromptTokens: number;
  systemTokens: number;
  conversationTokens: number;
  toolSchemaTokens: number;
  toolOutputTokens: number;
  providerPromptTokens?: number;
  providerCompletionTokens?: number;
  usage: AgentUsage;
  status: 'estimated' | 'measured';
}
export interface ComposerContextState {
  sessionId: string;
  model: string;
  messageCount: number;
  messageChars: number;
  modelContextWindowTokens: number;
  modelContextWindowSource: 'per-model override' | 'provider-reported' | 'model catalog' | 'model-family estimate' | 'server setting' | 'fallback';
  snapshots: ComposerContextSnapshot[];
  compaction?: {
    status: 'running' | 'completed' | 'failed';
    reason: 'auto' | 'overflow' | 'manual';
    beforeTokens?: number;
    afterTokens?: number;
    error?: string;
  };
}
export interface ComposerResponse {
  reply: string;
  intent: { kind: string; via?: string };
  scan?: ScanRun;
  downloadUrl?: string;
  toolCalls?: ComposerToolCallRecord[];
  reasoning?: string;
  usage?: AgentUsage;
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
export interface GhRepoSummary {
  fullName: string;
  url: string;
  isPrivate: boolean;
  description: string | null;
  updatedAt: string;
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
