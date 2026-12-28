import crypto from 'node:crypto';
import { AuditLog, verifyAuditChain } from './audit.js';
import { buildBlastRadiusGraph, buildCrossFileChains } from './graph/index.js';
import { enrichChainExplanations, getLlmMode } from './llm.js';
import { runPatchAndVerifyLoop } from './patcher/index.js';
import { scanFile } from './scanner/index.js';
import type { Finding, ScanRun, ScannedFile, ScannedFileInput } from './types.js';

export const HONEST_DISCLAIMER =
  'Passing these checks proves only that the YAML/Dockerfile parsed cleanly, the targeted configured rule cleared, and no new configured rule triggered. It does NOT prove the application still runs or that the entire system is secure.';

export async function executeScanPipeline(
  sourceType: ScanRun['sourceType'],
  sourceRef: string,
  inputs: ScannedFileInput[]
): Promise<ScanRun> {
  const id = crypto.randomUUID().slice(0, 8);
  const createdAt = new Date().toISOString();
  const audit = new AuditLog();

  audit.append('ingest', 'ingestor', `Loaded ${inputs.length} configuration file(s) from ${sourceType}: ${sourceRef}`);

  const files: ScannedFile[] = [];
  const findings: Finding[] = [];

  for (const input of inputs) {
    const res = scanFile(input.path, input.content, input.kind);
    files.push(res.file);
    findings.push(...res.findings);
    if (!res.file.syntaxValid) {
      audit.append('parse', 'parser', `Syntax error in ${input.path}: ${res.file.syntaxError}`);
    } else {
      audit.append(
        'scan',
        'deterministic-scanner',
        `Scanned ${input.path} (${res.file.kind}) -> ${res.findings.length} finding(s)`
      );
    }
  }

  for (const ctx of findings.filter((f) => f.status === 'suppressed_context')) {
    audit.append('context', 'context-rule-engine', `Suppressed ${ctx.ruleId} at ${ctx.filePath}:${ctx.line} — ${ctx.contextNote}`);
  }

  // Initial cross-file correlation before patching
  const initialChains = buildCrossFileChains(files, findings);
  audit.append(
    'correlate',
    'cross-file-graph',
    `Correlated ${initialChains.length} cross-file risk chain(s) across ${files.length} file(s)`
  );

  // Closed-loop patch + deterministic re-parse & re-scan
  const patchResult = runPatchAndVerifyLoop(files, findings);
  for (const attempt of patchResult.attempts) {
    audit.append(
      'verify_patch',
      'deterministic-verifier',
      `[${attempt.verificationStatus}] ${attempt.filePath} (${attempt.targetedRuleIds.join(', ')}): cleared=[${attempt.clearedRuleIds.join(', ')}] regressions=[${attempt.newRegressionRuleIds.join(', ')}]`
    );
  }

  // Re-evaluate chains after verified patches
  let chains = buildCrossFileChains(patchResult.patchedFiles, patchResult.updatedFindings);

  // Optional advisory-only LLM enrichment (never overrides deterministic findings)
  const llmRes = await enrichChainExplanations(chains);
  chains = llmRes.chains;
  audit.append('advisor', llmRes.mode, `Advisor explanation completed in ${llmRes.mode} mode (advisory only, zero rule overrides)`);

  const graph = buildBlastRadiusGraph(patchResult.patchedFiles, patchResult.updatedFindings, chains);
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
      'In-memory patch re-parse, targeted rule clearance check, and regression scan',
      'SHA-256 hash-chained audit receipt verification',
    ],
    disclaimer: HONEST_DISCLAIMER,
  };

  return {
    id,
    sourceType,
    sourceRef,
    llmMode: llmRes.mode ?? getLlmMode(),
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
