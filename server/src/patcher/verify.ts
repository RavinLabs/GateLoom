import { createTwoFilesPatch } from 'diff';
import { scanFile } from '../scanner/index.js';
import type { Finding, PatchAttempt, ScannedFile } from '../types.js';
import { applyDeterministicComposePatch } from './compose.js';
import { applyDeterministicDockerfilePatch } from './dockerfile.js';
import { applyDeterministicWorkflowPatch } from './workflow.js';

const MANUAL_REVIEW_ONLY_RULES = new Set([
  'DF-002', // Requires real registry @sha256 digest — never fabricate
  'DF-004', // Requires verified checksum or artifact commit
  'DF-005', // HEALTHCHECK is app-port/path specific
  'GH-005', // Requires verified 40-char Action commit SHA from GitHub API
  'DC-001', // Removing privileged: true can break hardware/network apps — review
  'DC-002', // Replacing docker.sock requires architecture change (proxy)
]);

export interface PatchResult {
  patchedFiles: ScannedFile[];
  updatedFindings: Finding[];
  attempts: PatchAttempt[];
  combinedDiff: string;
}

export function runPatchAndVerifyLoop(files: ScannedFile[], findings: Finding[]): PatchResult {
  const updatedFindings: Finding[] = findings.map((f) => ({ ...f }));
  const patchedFiles: ScannedFile[] = files.map((f) => ({ ...f }));
  const attempts: PatchAttempt[] = [];
  const diffParts: string[] = [];

  for (const file of patchedFiles) {
    const fileFindings = updatedFindings.filter((f) => f.filePath === file.path && f.status === 'open');
    if (fileFindings.length === 0) continue;

    // Mark findings that require external digests/SHAs or architecture changes honestly as manual_review
    for (const f of fileFindings) {
      if (MANUAL_REVIEW_ONLY_RULES.has(f.ruleId)) {
        f.status = 'manual_review';
        attempts.push({
          id: `manual:${f.id}`,
          filePath: file.path,
          attemptNo: 1,
          source: 'deterministic',
          targetedRuleIds: [f.ruleId],
          summary: f.remediationHint,
          parseOk: true,
          clearedRuleIds: [],
          remainingRuleIds: [f.ruleId],
          newRegressionRuleIds: [],
          verificationStatus: 'manual_review',
        });
      }
    }

    const autoFixable = fileFindings.filter((f) => f.status === 'open');
    if (autoFixable.length === 0) continue;

    const beforeRuleIds = new Set(autoFixable.map((f) => f.ruleId));

    const result =
      file.kind === 'workflow'
        ? applyDeterministicWorkflowPatch(file.content, autoFixable)
        : file.kind === 'dockerfile'
          ? applyDeterministicDockerfilePatch(file.content, autoFixable)
          : applyDeterministicComposePatch(file.content, autoFixable);

    if (result.targeted.length === 0 || result.patched === file.content) {
      for (const f of autoFixable) f.status = 'manual_review';
      continue;
    }

    // Closed-loop deterministic re-parse & re-scan
    const rescan = scanFile(file.path, result.patched, file.kind);
    const afterOpenRuleIds = new Set(
      rescan.findings.filter((f) => f.status === 'open').map((f) => f.ruleId)
    );

    const clearedRuleIds = result.targeted.filter((r) => !afterOpenRuleIds.has(r));
    const remainingRuleIds = result.targeted.filter((r) => afterOpenRuleIds.has(r));
    const newRegressionRuleIds = [...afterOpenRuleIds].filter(
      (r) => !beforeRuleIds.has(r) && !fileFindings.some((f) => f.ruleId === r)
    );

    const unifiedDiff = createTwoFilesPatch(`a/${file.path}`, `b/${file.path}`, file.content, result.patched);
    const passed = rescan.file.syntaxValid && remainingRuleIds.length === 0 && newRegressionRuleIds.length === 0;

    attempts.push({
      id: `patch:${file.path}:1`,
      filePath: file.path,
      attemptNo: 1,
      source: 'deterministic',
      targetedRuleIds: result.targeted,
      summary: result.summary.join('; '),
      parseOk: rescan.file.syntaxValid,
      parseError: rescan.file.syntaxError,
      clearedRuleIds,
      remainingRuleIds,
      newRegressionRuleIds,
      verificationStatus: passed ? 'passed' : 'manual_review',
      unifiedDiff,
    });

    if (passed) {
      file.patchedContent = result.patched;
      diffParts.push(unifiedDiff);
      for (const f of autoFixable) {
        if (clearedRuleIds.includes(f.ruleId)) {
          f.status = 'fixed_verified';
        } else {
          f.status = 'manual_review';
        }
      }
    } else {
      for (const f of autoFixable) {
        f.status = 'manual_review';
      }
    }
  }

  return {
    patchedFiles,
    updatedFindings,
    attempts,
    combinedDiff: diffParts.join('\n'),
  };
}
