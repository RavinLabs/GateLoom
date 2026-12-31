import { resolveProviderConfig } from '../config.js';
import { fetchGitHubRepoSnapshot } from './github.js';
import { getPullRequestDiff } from './githubPowerOps.js';
import { executeScanPipeline } from '../core/pipeline.js';
import { analyzeCiRunnerHardening } from '../scanner/ci-containers/ciHardening.js';
import { runCustomRulesScan } from '../scanner/sast/customRules.js';
import { runPolyglotSastScan } from '../scanner/sast/polyglotSast.js';
import { analyzeDependencyReachability, type ReachabilityReport } from '../scanner/sast/reachability.js';
import { analyzeSupplyChainBehavior } from '../scanner/supply-chain/supplyChainBehavior.js';
import { RunStore } from '../core/store.js';
import type { Finding, ScanRun } from '../types.js';

export const PR_GATE_MARKER = '<!-- gateloom-pr-gate -->';
const CHECK_RUN_NAME = 'GateLoom Security Gate';
const MAX_ANNOTATIONS_PER_BATCH = 50;

export type PrGateFailSeverity = 'critical' | 'high' | 'medium' | 'low';

const SEV_RANK: Record<PrGateFailSeverity, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

export interface GitHubCheckAnnotation {
  path: string;
  start_line: number;
  end_line: number;
  annotation_level: 'failure' | 'warning' | 'notice';
  title: string;
  message: string;
}

export interface PrGateEvaluation {
  conclusion: 'success' | 'failure' | 'neutral';
  failOn: PrGateFailSeverity;
  prIntroduced: Finding[];
  preExisting: Finding[];
  touchedChainsCount: number;
  annotations: GitHubCheckAnnotation[];
  summaryTitle: string;
  summaryMarkdown: string;
  commentMarkdown: string;
  auditHash: string;
  coverageLine: string;
  reachabilitySummary?: string;
}

export interface PrGateResult {
  owner: string;
  repo: string;
  prNumber: number;
  headSha: string;
  scanId: string;
  dryRun: boolean;
  evaluation: PrGateEvaluation;
  checkRun?: { id: number; htmlUrl: string; conclusion: string };
  comment?: { id: number; htmlUrl: string; updated: boolean };
}

function ghHeaders(token: string): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'User-Agent': 'GateLoom-PrGate/0.58',
    'Content-Type': 'application/json',
  };
}

/** Parse added/modified target line numbers per file from a unified PR diff. */
export function parseChangedLinesFromDiff(diff: string): Map<string, Set<number>> {
  const map = new Map<string, Set<number>>();
  let currentFile = '';
  let newLine = 0;

  for (const rawLine of diff.split(/\r?\n/)) {
    if (rawLine.startsWith('+++ b/')) {
      currentFile = rawLine.slice(6).trim();
      if (!map.has(currentFile)) map.set(currentFile, new Set());
      continue;
    }
    if (rawLine.startsWith('+++ /dev/null')) {
      currentFile = '';
      continue;
    }
    const hunk = rawLine.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunk) {
      newLine = Number(hunk[1]);
      continue;
    }
    if (!currentFile || newLine <= 0) continue;
    if (rawLine.startsWith('+') && !rawLine.startsWith('+++')) {
      map.get(currentFile)!.add(newLine);
      newLine += 1;
    } else if (rawLine.startsWith('-') && !rawLine.startsWith('---')) {
      // Removed line does not advance target line number
    } else if (rawLine.startsWith(' ')) {
      newLine += 1;
    }
  }
  return map;
}

function isFindingTouchedByPr(f: Finding, changedLines: Map<string, Set<number>>): boolean {
  const touched = changedLines.get(f.filePath);
  if (!touched) return false;
  if (touched.size === 0) return true;
  if (touched.has(f.line)) return true;
  // Treat file-level rules (line 1, e.g. lockfile CVEs or missing headers) as touched when the file changed
  return f.line <= 1;
}

function annotationLevel(sev: Finding['severity'], failOn: PrGateFailSeverity): GitHubCheckAnnotation['annotation_level'] {
  const rank = SEV_RANK[sev as PrGateFailSeverity] ?? 2;
  if (rank >= SEV_RANK[failOn]) return 'failure';
  if (sev === 'medium') return 'warning';
  return 'notice';
}

function lastAuditHash(run: ScanRun): string {
  const last = run.auditTrail[run.auditTrail.length - 1];
  return last?.hash ?? 'none';
}

function findCoverageLine(run: ScanRun): string {
  const found = run.summary.checksPerformed.find((c) => c.startsWith('Repository coverage:'));
  return found ? found.replace(/^Repository coverage:\s*/, '') : `${run.summary.totalFiles} files scanned`;
}

/**
 * Evaluate a ScanRun against a PR's changed files/lines.
 * Separates PR-introduced findings from pre-existing backlog so teams never get blocked by old debt.
 */
export function evaluatePrGate(
  run: ScanRun,
  changedLines: Map<string, Set<number>>,
  failOn: PrGateFailSeverity = 'high',
  reachability?: ReachabilityReport,
): PrGateEvaluation {
  const prIntroduced: Finding[] = [];
  const preExisting: Finding[] = [];

  for (const f of run.findings) {
    if (f.status === 'suppressed_context' || f.status === 'fixed_verified') continue;
    if (isFindingTouchedByPr(f, changedLines)) {
      prIntroduced.push(f);
    } else {
      preExisting.push(f);
    }
  }

  const touchedFiles = new Set(changedLines.keys());
  const touchedChains = run.chains.filter((c) =>
    c.links.some((l) => touchedFiles.has(l.filePath)),
  );

  const blockingFindings = prIntroduced.filter(
    (f) => (SEV_RANK[f.severity as PrGateFailSeverity] ?? 2) >= SEV_RANK[failOn],
  );
  const blockingChains = touchedChains.filter(
    (c) => (SEV_RANK[c.severity as PrGateFailSeverity] ?? 2) >= SEV_RANK[failOn],
  );

  const conclusion: PrGateEvaluation['conclusion'] =
    blockingFindings.length > 0 || blockingChains.length > 0
      ? 'failure'
      : prIntroduced.length > 0
        ? 'neutral'
        : 'success';

  const annotations: GitHubCheckAnnotation[] = prIntroduced
    .slice(0, MAX_ANNOTATIONS_PER_BATCH)
    .map((f) => ({
      path: f.filePath,
      start_line: Math.max(1, f.line || 1),
      end_line: Math.max(1, f.line || 1),
      annotation_level: annotationLevel(f.severity, failOn),
      title: `[${f.ruleId}] ${f.severity.toUpperCase()} — ${f.title}`.slice(0, 250),
      message: `${f.description}\n\nRemediation: ${f.remediationHint}`.slice(0, 1000),
    }));

  const coverageLine = findCoverageLine(run);
  const auditHash = lastAuditHash(run);
  const summaryTitle =
    conclusion === 'failure'
      ? `Blocked: ${blockingFindings.length} PR-introduced finding(s) >= ${failOn}`
      : conclusion === 'neutral'
        ? `Passed with notes: ${prIntroduced.length} non-blocking PR finding(s)`
        : `Passed: 0 blocking PR-introduced findings`;

  const lines: string[] = [
    `### GateLoom Security Gate — ${conclusion === 'failure' ? 'BLOCKED' : conclusion === 'neutral' ? 'PASSED (Notes)' : 'PASSED'}`,
    '',
    `| Metric | Value |`,
    `| :--- | :--- |`,
    `| **Decision** | \`${conclusion.toUpperCase()}\` (policy: fail on \`${failOn}+\`) |`,
    `| **PR-Introduced Findings** | **${prIntroduced.length}** (${blockingFindings.length} blocking) |`,
    `| **Pre-Existing Backlog** | ${preExisting.length} *(non-blocking)* |`,
    `| **Touched Cross-File Chains** | ${touchedChains.length} (${blockingChains.length} blocking) |`,
    `| **Coverage** | \`${coverageLine}\` |`,
    ...(reachability && reachability.totalCves > 0
      ? [`| **CVE Reachability** | \`${reachability.reachable} reachable · ${reachability.imported} imported · ${reachability.unreachable} direct-unreachable · ${reachability.unknown} unknown\` |`]
      : []),
    `| **Audit Receipt** | \`${auditHash.slice(0, 16)}…\` (chain valid: \`${run.auditChainValid}\`) |`,
  ];

  if (prIntroduced.length > 0) {
    lines.push('', '#### PR-Introduced Findings', '| Severity | Rule | Location | Summary |', '| :---: | :--- | :--- | :--- |');
    for (const f of prIntroduced.slice(0, 20)) {
      lines.push(`| \`${f.severity}\` | \`${f.ruleId}\` | \`${f.filePath}:${f.line}\` | ${f.title} |`);
    }
  }

  if (touchedChains.length > 0) {
    lines.push('', '#### Cross-File Chains Touched by This PR');
    for (const c of touchedChains.slice(0, 10)) {
      const chainFiles = [...new Set(c.links.map((l) => l.filePath))];
      lines.push(`- **\`${c.chainId}\` (${c.severity})** — ${c.title} (\`${chainFiles.join('` → `')}\`)`);
    }
  }

  lines.push(
    '',
    `> **Honest scope:** ${run.summary.disclaimer}`,
    `> Scan ID: \`${run.id}\` · Policy: only newly introduced or PR-touched findings block merge.`,
  );

  const summaryMarkdown = lines.join('\n');
  const commentMarkdown = `${PR_GATE_MARKER}\n${summaryMarkdown}`;

  return {
    conclusion,
    failOn,
    prIntroduced,
    preExisting,
    touchedChainsCount: touchedChains.length,
    annotations,
    summaryTitle,
    summaryMarkdown,
    commentMarkdown,
    auditHash,
    coverageLine,
    reachabilitySummary: reachability && reachability.totalCves > 0
      ? `${reachability.reachable} reachable, ${reachability.imported} imported, ${reachability.unreachable} direct-unreachable, ${reachability.unknown} unknown`
      : undefined,
  };
}

/** Create a GitHub Check Run with inline code annotations. */
export async function postGitHubCheckRun(params: {
  owner: string;
  repo: string;
  headSha: string;
  evaluation: PrGateEvaluation;
  token: string;
}): Promise<{ id: number; htmlUrl: string; conclusion: string }> {
  const { owner, repo, headSha, evaluation, token } = params;
  const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/check-runs`, {
    method: 'POST',
    headers: ghHeaders(token),
    body: JSON.stringify({
      name: CHECK_RUN_NAME,
      head_sha: headSha,
      status: 'completed',
      conclusion: evaluation.conclusion,
      output: {
        title: evaluation.summaryTitle,
        summary: evaluation.summaryMarkdown,
        annotations: evaluation.annotations.slice(0, MAX_ANNOTATIONS_PER_BATCH),
      },
    }),
    signal: AbortSignal.timeout(12_000),
  });
  const data = (await res.json().catch(() => ({}))) as { id?: number; html_url?: string; message?: string };
  if (!res.ok) throw new Error(data.message || `Failed to create Check Run (HTTP ${res.status}).`);
  return { id: data.id ?? 0, htmlUrl: data.html_url ?? '', conclusion: evaluation.conclusion };
}

/** Update GateLoom's single sticky PR comment (or create it once). */
export async function upsertStickyPrComment(params: {
  owner: string;
  repo: string;
  prNumber: number;
  body: string;
  token: string;
}): Promise<{ id: number; htmlUrl: string; updated: boolean }> {
  const { owner, repo, prNumber, body, token } = params;
  const listRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/issues/${prNumber}/comments?per_page=100`,
    { headers: ghHeaders(token), signal: AbortSignal.timeout(10_000) },
  );
  let existingId: number | null = null;
  if (listRes.ok) {
    const comments = (await listRes.json()) as Array<{ id?: number; body?: string }>;
    const match = comments.find((c) => typeof c.body === 'string' && c.body.includes(PR_GATE_MARKER));
    if (match?.id) existingId = match.id;
  }

  if (existingId !== null) {
    const patchRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/issues/comments/${existingId}`, {
      method: 'PATCH',
      headers: ghHeaders(token),
      body: JSON.stringify({ body }),
      signal: AbortSignal.timeout(12_000),
    });
    const patched = (await patchRes.json().catch(() => ({}))) as { id?: number; html_url?: string; message?: string };
    if (!patchRes.ok) throw new Error(patched.message || `Failed to update PR comment (HTTP ${patchRes.status}).`);
    return { id: patched.id ?? existingId, htmlUrl: patched.html_url ?? '', updated: true };
  }

  const createRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/issues/${prNumber}/comments`, {
    method: 'POST',
    headers: ghHeaders(token),
    body: JSON.stringify({ body }),
    signal: AbortSignal.timeout(12_000),
  });
  const created = (await createRes.json().catch(() => ({}))) as { id?: number; html_url?: string; message?: string };
  if (!createRes.ok) throw new Error(created.message || `Failed to post PR comment (HTTP ${createRes.status}).`);
  return { id: created.id ?? 0, htmlUrl: created.html_url ?? '', updated: false };
}

/**
 * End-to-end PR Gate orchestrator used by GitHub webhooks, Composer, MCP, and CLI.
 */
export async function runPullRequestGate(params: {
  owner: string;
  repo: string;
  prNumber: number;
  token: string;
  headSha?: string;
  failOn?: PrGateFailSeverity;
  dryRun?: boolean;
  tenantId?: string;
}): Promise<PrGateResult> {
  const { owner, repo, prNumber, token, failOn = 'high', dryRun = false, tenantId = 'default' } = params;
  const prRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/pulls/${prNumber}`, {
    headers: ghHeaders(token),
    signal: AbortSignal.timeout(10_000),
  });
  if (!prRes.ok) throw new Error(`Failed to fetch PR #${prNumber} metadata (HTTP ${prRes.status}).`);
  const prMeta = (await prRes.json()) as { head?: { sha?: string; ref?: string } };
  const headSha = params.headSha || prMeta.head?.sha || '';
  if (!headSha) throw new Error(`Could not resolve head SHA for PR #${prNumber}.`);

  const repoUrl = `https://github.com/${owner}/${repo}`;
  const [diffRes, snapshot] = await Promise.all([
    getPullRequestDiff(owner, repo, prNumber, token),
    fetchGitHubRepoSnapshot(repoUrl, token),
  ]);

  const changedLines = parseChangedLinesFromDiff(diffRes.diff);
  const run = await executeScanPipeline('github', repoUrl, snapshot.files, resolveProviderConfig(), {
    coverage: snapshot.coverage,
  });

  // Unified One-Pass PR Gate: merge custom org rules, supply-chain behavior, polyglot SAST, and CI hardening
  const customReport = runCustomRulesScan(snapshot.files);
  const supplyReport = analyzeSupplyChainBehavior(snapshot.files);
  const polyReport = runPolyglotSastScan(snapshot.files);
  const ciReport = analyzeCiRunnerHardening(snapshot.files);
  const seenKeys = new Set(run.findings.map((f) => `${f.ruleId}:${f.filePath}:${f.line}`));
  for (const extra of [...customReport.findings, ...supplyReport.findings, ...polyReport.findings, ...ciReport.findings]) {
    const key = `${extra.ruleId}:${extra.filePath}:${extra.line}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    run.findings.push(extra);
  }
  const reachability = analyzeDependencyReachability(snapshot.files, run.findings);
  run.summary.checksPerformed.push(
    `Unified PR Gate analyzers: customRules=${customReport.rulesLoaded}, supplyChain=${supplyReport.findings.length}, polyglotSast=${polyReport.findings.length}, ciHarden=${ciReport.findings.length}, reachability=${reachability.reachable}/${reachability.totalCves} reachable`,
  );
  new RunStore().save(run, tenantId);

  const evaluation = evaluatePrGate(run, changedLines, failOn, reachability);
  const result: PrGateResult = {
    owner,
    repo,
    prNumber,
    headSha,
    scanId: run.id,
    dryRun,
    evaluation,
  };

  if (!dryRun) {
    const [checkRun, comment] = await Promise.all([
      postGitHubCheckRun({ owner, repo, headSha, evaluation, token }),
      upsertStickyPrComment({ owner, repo, prNumber, body: evaluation.commentMarkdown, token }),
    ]);
    result.checkRun = checkRun;
    result.comment = comment;
  }

  return result;
}
