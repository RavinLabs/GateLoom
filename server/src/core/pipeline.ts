import crypto from 'node:crypto';
import { AgentRunner, mapWithConcurrency } from '../agents/index.js';
import { AuditLog, verifyAuditChain } from './audit.js';
import { resolveProviderConfig, type ProviderConfig } from '../config.js';
import type { PatchResult } from '../patcher/index.js';
import { buildPostureFindings, scanAppSecurityFiles, type RepoCoverageSummary } from '../scanner/sast/appSecurityCode.js';
import { runOsvLockfileAudit } from '../scanner/supply-chain/osvAudit.js';
import { buildDefaultToolRegistry, type CorrelateOutput, type ScanFilesOutput } from '../tools/index.js';
import type { AdvisorResult } from '../providers/index.js';
import type {
  CrossFileChain,
  Finding,
  ScanRun,
  ScannedFile,
  ScannedFileInput,
} from '../types.js';
export const HONEST_DISCLAIMER =
  'Passing these checks proves only that the configuration files parsed cleanly across the detected categories, the targeted configured rule cleared, and no new configured rule triggered. It does NOT prove the application still runs or that the entire system is secure.';
const SUBAGENT_CONCURRENCY = 3;
/**
 * Supervisor pipeline: a root supervisor agent spawns subagents per file/task.
 * Scanner and patcher subagents run in parallel (bounded); a failed subagent is
 * recorded in the agent tree and audit log and the run continues without it.
 * Every agent execution emits typed events, so the run is fully reconstructable.
 */
export interface ScanMeta {
  sessionId?: string;
  coverage?: RepoCoverageSummary;
}
export async function executeScanPipeline(
  sourceType: ScanRun['sourceType'],
  sourceRef: string,
  inputs: ScannedFileInput[],
  providerConfig: ProviderConfig = resolveProviderConfig(),
  meta?: ScanMeta
): Promise<ScanRun> {
  const id = crypto.randomUUID().slice(0, 8);
  const createdAt = new Date().toISOString();
  const audit = new AuditLog();
  const tools = buildDefaultToolRegistry(providerConfig);
  const runner = new AgentRunner(audit);
  const supervisor = runner.createRoot(
    'supervisor',
    `scan ${sourceType} ${sourceRef} (${inputs.length} input file(s))`
  );
  async function runTool<I, O>(name: string, input: I): Promise<O> {
    const started = Date.now();
    audit.append('step/start', 'pipeline', `tool=${name} started`);
    try {
      const output = await tools.get<I, O>(name).execute(input);
      audit.append('step/end', 'pipeline', `tool=${name} completed in ${Date.now() - started}ms`);
      return output;
    } catch (err) {
      audit.append('step/error', 'pipeline', `tool=${name} failed: ${err instanceof Error ? err.message : String(err)}`);
      throw err;
    }
  }
  audit.append('ingest', 'ingestor', `Loaded ${inputs.length} configuration file(s) from ${sourceType}: ${sourceRef}${meta?.sessionId ? ` session=${meta.sessionId}` : ''}`);
  // --- Scanner subagents: one per input file, in parallel -------------------
  const scanResults = await mapWithConcurrency(inputs, SUBAGENT_CONCURRENCY, async (input) => {
    try {
      return await runner.spawn(`scanner:${input.path}`, supervisor.id, `scan ${input.path}`, () =>
        runTool<ScannedFileInput[], ScanFilesOutput>('scan-files', [input])
      );
    } catch {
      return null; // failure already recorded on the agent record + audit log
    }
  });
  const files: ScannedFile[] = [];
  const findings: Finding[] = [];
  for (const res of scanResults) {
    if (!res) continue;
    files.push(...res.files);
    findings.push(...res.findings);
  }
  // App-level static security checks (framework configs, middleware, auth/crypto/webhook code)
  const appFindings = scanAppSecurityFiles(inputs);
  if (appFindings.length > 0) {
    findings.push(...appFindings);
    audit.append('scan', 'app-security-scanner', `Found ${appFindings.length} code/config security finding(s)`);
  }
  // Repo governance posture findings (missing CI workflows, missing CODEOWNERS)
  const postureFindings = meta?.coverage ? buildPostureFindings(meta.coverage) : [];
  if (postureFindings.length > 0) {
    findings.push(...postureFindings);
    audit.append('scan', 'repo-posture', `Detected ${postureFindings.length} repository posture gap(s)`);
  }
  // Real OSV.dev supply-chain CVE audit on lockfiles (gracefully offline-safe)
  const osvResult = await runOsvLockfileAudit(inputs);
  if (osvResult.findings.length > 0) {
    findings.push(...osvResult.findings);
  }
  audit.append(
    'scan',
    'osv-audit',
    osvResult.packagesChecked > 0
      ? `Checked ${osvResult.packagesChecked}${osvResult.totalPackagesFound > osvResult.packagesChecked ? `/${osvResult.totalPackagesFound}` : ''} locked package(s) via OSV.dev (${osvResult.findings.length} advisory group(s))`
      : `OSV.dev lockfile audit skipped (${osvResult.note ?? 'no lockfile'})`,
  );
  for (const file of files) {
    if (!file.syntaxValid) {
      audit.append('parse', 'parser', `Syntax error in ${file.path}: ${file.syntaxError}`);
    }
  }
  for (const ctx of findings.filter((f) => f.status === 'suppressed_context')) {
    audit.append('context', 'context-rule-engine', `Suppressed ${ctx.ruleId} at ${ctx.filePath}:${ctx.line} — ${ctx.contextNote}`);
  }
  // --- Correlator subagent (pre-patch) --------------------------------------
  const { chains: initialChains } = await runner.spawn(
    'correlator',
    supervisor.id,
    'pre-patch cross-file correlation',
    () => runTool<{ files: ScannedFile[]; findings: Finding[] }, CorrelateOutput>('correlate', { files, findings })
  );
  audit.append('correlate', 'cross-file-graph', `Correlated ${initialChains.length} cross-file risk chain(s) across ${files.length} file(s)`);
  // --- Patcher subagents: one per file, in parallel --------------------------
  const patchResults = await mapWithConcurrency(files, SUBAGENT_CONCURRENCY, async (file) => {
    const subset = findings.filter((f) => f.filePath === file.path);
    try {
      return await runner.spawn(`patcher:${file.path}`, supervisor.id, `patch+verify ${file.path}`, () =>
        runTool<{ files: ScannedFile[]; findings: Finding[] }, PatchResult>('patch-and-verify', {
          files: [file],
          findings: subset,
        })
      );
    } catch {
      return null;
    }
  });
  const patchedFiles: ScannedFile[] = [];
  const updatedFindings: Finding[] = [];
  const allAttempts: PatchResult['attempts'] = [];
  const diffParts: string[] = [];
  files.forEach((file, index) => {
    const res = patchResults[index];
    if (res) {
      patchedFiles.push(res.patchedFiles[0] ?? file);
      updatedFindings.push(...res.updatedFindings);
      allAttempts.push(...res.attempts);
      if (res.combinedDiff) diffParts.push(res.combinedDiff);
    } else {
      patchedFiles.push(file);
      updatedFindings.push(...findings.filter((f) => f.filePath === file.path));
    }
  });
  // Preserve repo-level posture findings whose virtual paths aren't in `files`
  for (const pf of postureFindings) {
    if (!updatedFindings.some((f) => f.id === pf.id)) {
      updatedFindings.push(pf);
    }
  }
  const patchResult: PatchResult = {
    patchedFiles,
    updatedFindings,
    attempts: allAttempts,
    combinedDiff: diffParts.join('\n'),
  };
  for (const attempt of patchResult.attempts) {
    audit.append(
      'verify_patch',
      'deterministic-verifier',
      `[${attempt.verificationStatus}] attempt ${attempt.attemptNo} ${attempt.filePath} (${attempt.targetedRuleIds.join(', ')}): cleared=[${attempt.clearedRuleIds.join(', ')}] regressions=[${attempt.newRegressionRuleIds.join(', ')}]`
    );
  }
  // --- Correlator subagent (post-patch) --------------------------------------
  let chains: CrossFileChain[] = (
    await runner.spawn('correlator', supervisor.id, 'post-patch cross-file correlation', () =>
      runTool<{ files: ScannedFile[]; findings: Finding[] }, CorrelateOutput>('correlate', {
        files: patchResult.patchedFiles,
        findings: patchResult.updatedFindings,
      })
    )
  ).chains;
  // --- Advisor subagent (advisory only, failure-isolated) ---------------------
  let advisor: AdvisorResult;
  try {
    advisor = await runner.spawn('advisor', supervisor.id, 'LLM chain explanations (advisory)', () =>
      runTool<{ chains: CrossFileChain[] }, AdvisorResult>('advise', { chains })
    );
  } catch {
    advisor = { mode: providerConfig.mode, chains, call: null };
  }
  chains = advisor.chains;
  if (advisor.call) {
    audit.append(
      'advisor',
      advisor.call.provider,
      `LLM advisor call model=${advisor.call.model} promptSha256=${advisor.call.promptHash} responseChars=${advisor.call.responseChars}`
    );
  }
  audit.append('advisor', providerConfig.mode, `Advisor explanation completed in ${providerConfig.mode} mode (advisory only, zero rule overrides)`);
  // --- Graph builder subagent -------------------------------------------------
  const graph = await runner.spawn('graph-builder', supervisor.id, 'blast-radius graph', () =>
    runTool<{ files: ScannedFile[]; findings: Finding[]; chains: CrossFileChain[] }, ScanRun['graph']>(
      'build-graph',
      { files: patchResult.patchedFiles, findings: patchResult.updatedFindings, chains }
    )
  );
  const completedAt = new Date().toISOString();
  const auditTrail = audit.getEvents();
  const auditChainValid = verifyAuditChain(auditTrail);
  const summary = {
    totalFiles: files.length,
    totalFindings: patchResult.updatedFindings.length,
    suppressedByContext: patchResult.updatedFindings.filter((f) => f.status === 'suppressed_context').length,
    fixedVerified: patchResult.updatedFindings.filter((f) => f.status === 'fixed_verified').length,
    manualReview: patchResult.updatedFindings.filter((f) => f.status === 'manual_review').length,
    openFindings: patchResult.updatedFindings.filter((f) => f.status === 'open').length,
    crossFileChains: chains.length,
    mitigatedChains: chains.filter((c) => c.status === 'mitigated_verified').length,
    checksPerformed: [
      'Span/line-aware YAML AST parsing (yaml LineCounter) + multi-category config scanning (CI/CD, Docker, K8s, IaC, Serverless, Packages, Secrets/Headers, Governance)',
      'Deterministic cross-file correlation (CF-001 – CF-008 across CI/CD, containers, Kubernetes, IaC, serverless, supply chain, secrets, and governance)',
      'Application security checks on framework configs & auth/middleware/crypto/webhook code',
      osvResult.packagesChecked > 0
        ? `Real OSV.dev CVE lookup (${osvResult.packagesChecked}${osvResult.totalPackagesFound > osvResult.packagesChecked ? `/${osvResult.totalPackagesFound}` : ''} locked package(s), ${osvResult.findings.length} vulnerable)`
        : `OSV.dev CVE lookup (${osvResult.note ?? 'no lockfile present'})`,
      meta?.coverage
        ? `Repository coverage: ${meta.coverage.scannedFiles}/${meta.coverage.totalTreeFiles} tree files · stacks=[${meta.coverage.detectedStacks.join(', ') || 'generic'}] · CI=${meta.coverage.hasCiWorkflows ? 'yes' : 'no'} · CODEOWNERS=${meta.coverage.hasCodeowners ? 'yes' : 'no'}`
        : 'Repository posture check (local/paste mode — full Git tree not provided)',
      'Deterministic context exception rules (CTX-LOCAL-DEV — no LLM suppression)',
      'In-memory patch re-parse, targeted rule clearance check, and regression scan (bounded 2-attempt retry, frozen findings context)',
      'SHA-256 hash-chained audit receipt verification',
    ],
    disclaimer: HONEST_DISCLAIMER,
  };
  const failedAgents = runner.records.filter((a) => a.status === 'failed').length;
  runner.finishRoot(
    supervisor,
    `completed: ${files.length} file(s), ${summary.totalFindings} finding(s), ${summary.fixedVerified} fixed+verified, ${failedAgents === 0 ? '0 subagent failures' : `${failedAgents} subagent failure(s) isolated`}`
  );
  return {
    id,
    sourceType,
    sourceRef,
    llmMode: providerConfig.mode,
    sessionId: meta?.sessionId,
    conversationId: meta?.sessionId,
    status: 'completed',
    createdAt,
    completedAt,
    files: patchResult.patchedFiles,
    findings: patchResult.updatedFindings,
    chains,
    graph,
    patchAttempts: patchResult.attempts,
    agents: runner.records,
    combinedDiff: patchResult.combinedDiff,
    auditTrail,
    auditChainValid,
    summary,
  };
}
