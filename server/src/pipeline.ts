import crypto from 'node:crypto';
import { AuditLog, verifyAuditChain } from './audit.js';
import { resolveProviderConfig, type ProviderConfig } from './config.js';
import type { PatchResult } from './patcher/index.js';
import { buildDefaultToolRegistry, type CorrelateOutput, type ScanFilesOutput } from './tools/index.js';
import type { AdvisorResult } from './providers/index.js';
import type { CrossFileChain, Finding, ScanRun, ScannedFile, ScannedFileInput } from './types.js';

export const HONEST_DISCLAIMER =
  'Passing these checks proves only that the YAML/Dockerfile parsed cleanly, the targeted configured rule cleared, and no new configured rule triggered. It does NOT prove the application still runs or that the entire system is secure.';

/**
 * Agent pipeline: named steps executed through the tool registry.
 * Every step emits typed trace events (step/start, step/end, step/error) into the
 * hash-chained audit log, so a run is fully reconstructable after the fact.
 */
export async function executeScanPipeline(
  sourceType: ScanRun['sourceType'],
  sourceRef: string,
  inputs: ScannedFileInput[],
  providerConfig: ProviderConfig = resolveProviderConfig()
): Promise<ScanRun> {
  const id = crypto.randomUUID().slice(0, 8);
  const createdAt = new Date().toISOString();
  const audit = new AuditLog();
  const tools = buildDefaultToolRegistry(providerConfig);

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

  audit.append('ingest', 'ingestor', `Loaded ${inputs.length} configuration file(s) from ${sourceType}: ${sourceRef}`);

  const { files, findings } = await runTool<ScannedFileInput[], ScanFilesOutput>('scan-files', inputs);
  for (const file of files) {
    if (!file.syntaxValid) {
      audit.append('parse', 'parser', `Syntax error in ${file.path}: ${file.syntaxError}`);
    }
  }

  for (const ctx of findings.filter((f) => f.status === 'suppressed_context')) {
    audit.append('context', 'context-rule-engine', `Suppressed ${ctx.ruleId} at ${ctx.filePath}:${ctx.line} — ${ctx.contextNote}`);
  }

  // Initial cross-file correlation before patching
  const { chains: initialChains } = await runTool<{ files: ScannedFile[]; findings: Finding[] }, CorrelateOutput>('correlate', { files, findings });
  audit.append(
    'correlate',
    'cross-file-graph',
    `Correlated ${initialChains.length} cross-file risk chain(s) across ${files.length} file(s)`
  );

  // Closed-loop patch + deterministic re-parse & re-scan (bounded retry inside the tool)
  const patchResult = await runTool<{ files: ScannedFile[]; findings: Finding[] }, PatchResult>('patch-and-verify', { files, findings });
  for (const attempt of patchResult.attempts) {
    audit.append(
      'verify_patch',
      'deterministic-verifier',
      `[${attempt.verificationStatus}] attempt ${attempt.attemptNo} ${attempt.filePath} (${attempt.targetedRuleIds.join(', ')}): cleared=[${attempt.clearedRuleIds.join(', ')}] regressions=[${attempt.newRegressionRuleIds.join(', ')}]`
    );
  }

  // Re-evaluate chains after verified patches
  let chains = (await runTool<{ files: ScannedFile[]; findings: Finding[] }, CorrelateOutput>('correlate', {
    files: patchResult.patchedFiles,
    findings: patchResult.updatedFindings,
  })).chains;

  // Optional advisory-only LLM enrichment (never overrides deterministic findings).
  // The exact call is logged so it is reconstructable from the audit trail.
  const advisor: AdvisorResult = await runTool<{ chains: CrossFileChain[] }, AdvisorResult>('advise', { chains });
  chains = advisor.chains;
  if (advisor.call) {
    audit.append(
      'advisor',
      advisor.call.provider,
      `LLM advisor call model=${advisor.call.model} promptSha256=${advisor.call.promptHash} responseChars=${advisor.call.responseChars}`
    );
  }
  audit.append('advisor', providerConfig.mode, `Advisor explanation completed in ${providerConfig.mode} mode (advisory only, zero rule overrides)`);

  const graph = await runTool<
    { files: ScannedFile[]; findings: Finding[]; chains: CrossFileChain[] },
    ScanRun['graph']
  >('build-graph', {
    files: patchResult.patchedFiles,
    findings: patchResult.updatedFindings,
    chains,
  });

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
      'Span/line-aware YAML AST parsing (yaml LineCounter) + Dockerfile directive scan',
      'Deterministic cross-file correlation (CF-001 secret build-arg, CF-002 CI-to-root, CF-003 script injection)',
      'Deterministic context exception rules (CTX-LOCAL-DEV — no LLM suppression)',
      'In-memory patch re-parse, targeted rule clearance check, and regression scan (bounded 2-attempt retry, frozen findings context)',
      'SHA-256 hash-chained audit receipt verification',
    ],
    disclaimer: HONEST_DISCLAIMER,
  };

  return {
    id,
    sourceType,
    sourceRef,
    llmMode: providerConfig.mode,
    status: 'completed',
    createdAt,
    completedAt,
    files: patchResult.patchedFiles,
    findings: patchResult.updatedFindings,
    chains,
    graph,
    patchAttempts: patchResult.attempts,
    combinedDiff: patchResult.combinedDiff,
    auditTrail,
    auditChainValid,
    summary,
  };
}
