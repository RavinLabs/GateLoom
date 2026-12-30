export type FileKind =
  | 'workflow'
  | 'dockerfile'
  | 'compose'
  | 'kubernetes'
  | 'iac'
  | 'serverless'
  | 'supply_chain'
  | 'secrets_headers'
  | 'governance'
  | 'ci_config';
export type Severity = 'critical' | 'high' | 'medium' | 'low';
export type FindingStatus = 'open' | 'suppressed_context' | 'fixed_verified' | 'manual_review';
export type LlmMode = 'live_llm' | 'deterministic_fallback';
export interface ScannedFileInput {
  path: string;
  content: string;
  kind?: FileKind;
}
export interface ScannedFile {
  path: string;
  kind: FileKind;
  content: string;
  patchedContent?: string;
  syntaxValid: boolean;
  syntaxError?: string;
}
export interface Finding {
  id: string;
  ruleId: string;
  severity: Severity;
  filePath: string;
  line: number;
  snippet: string;
  title: string;
  description: string;
  status: FindingStatus;
  contextNote?: string;
  remediationHint: string;
  /** Extracted identifier used for cross-file correlation (e.g. build-arg name) */
  meta?: Record<string, string>;
}
export interface CrossFileLink {
  filePath: string;
  line: number;
  snippet: string;
  role: 'source' | 'bridge' | 'sink';
  label: string;
}
export interface CrossFileChain {
  id: string;
  chainId: 'CF-001' | 'CF-002' | 'CF-003' | 'CF-004' | 'CF-005' | 'CF-006' | 'CF-007' | 'CF-008';
  severity: Severity;
  title: string;
  whyCrossFileMatters: string;
  explanation: string;
  relatedFindingIds: string[];
  links: CrossFileLink[];
  status: 'active' | 'mitigated_verified' | 'partial';
}
export interface GraphNode {
  id: string;
  label: string;
  kind: FileKind | 'secret' | 'build_arg' | 'finding' | 'chain';
  severity?: Severity;
  status?: string;
  filePath?: string;
  line?: number;
}
export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  severity?: Severity;
  animated?: boolean;
}
export interface PatchAttempt {
  id: string;
  filePath: string;
  attemptNo: number;
  source: 'deterministic' | 'llm';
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
export type AgentStatus = 'running' | 'completed' | 'failed';
export interface AgentRecord {
  id: string;
  name: string;
  role?: string;
  parentId?: string;
  status: AgentStatus;
  startedAt: string;
  completedAt?: string;
  durationMs?: number;
  summary: string;
}
export interface VerificationSummary {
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
}
export interface ScanRun {
  id: string;
  sourceType: 'local' | 'paste' | 'github';
  sourceRef: string;
  llmMode: LlmMode;
  /** Composer/CLI/MCP session that produced this scan (conversation thread id). */
  sessionId?: string;
  conversationId?: string;
  status: 'completed' | 'failed';
  createdAt: string;
  completedAt: string;
  files: ScannedFile[];
  findings: Finding[];
  chains: CrossFileChain[];
  graph: { nodes: GraphNode[]; edges: GraphEdge[] };
  patchAttempts: PatchAttempt[];
  agents: AgentRecord[];
  combinedDiff: string;
  auditTrail: AuditEvent[];
  auditChainValid: boolean;
  summary: VerificationSummary;
  error?: string;
}
