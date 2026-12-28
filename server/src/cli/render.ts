import type { ScanRun } from '../types.js';

const useColor = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;
const c = {
  reset: '[0m',
  bold: '[1m',
  red: '[31m',
  green: '[32m',
  yellow: '[33m',
  cyan: '[36m',
  dim: '[2m',
};

function paint(color: string, text: string): string {
  return useColor ? `${color}${text}${c.reset}` : text;
}

function severityBadge(severity: string): string {
  if (severity === 'critical' || severity === 'high') return paint(c.red, severity);
  if (severity === 'medium') return paint(c.yellow, severity);
  return paint(c.dim, severity);
}

export function renderScanSummary(run: ScanRun): string {
  const lines: string[] = [];
  lines.push(paint(c.bold, `GateLoom scan ${run.id}`) + paint(c.dim, `  (${run.sourceType}: ${run.sourceRef}, ${run.llmMode})`));
  if (run.sessionId) lines.push(paint(c.dim, `  session: ${run.sessionId}  conversation: ${run.conversationId ?? run.sessionId}`));
  lines.push('');
  lines.push(
    `Files: ${run.summary.totalFiles}   Findings: ${run.summary.totalFindings}   ` +
      `Chains: ${run.summary.crossFileChains} (${run.summary.mitigatedChains} mitigated)   ` +
      `Fixed+verified: ${paint(c.green, String(run.summary.fixedVerified))}   ` +
      `Manual review: ${paint(c.yellow, String(run.summary.manualReview))}   ` +
      `Context exceptions: ${run.summary.suppressedByContext}`
  );
  lines.push(`Audit chain: ${run.auditChainValid ? paint(c.green, 'VALID') : paint(c.red, 'BROKEN')}`);
  lines.push('');

  if (run.chains.length > 0) {
    lines.push(paint(c.bold, 'Cross-file risk chains'));
    for (const chain of run.chains) {
      lines.push(`  ${paint(c.cyan, chain.chainId)} [${chain.status}] ${chain.title}`);
    }
    lines.push('');
  }

  lines.push(paint(c.bold, 'Findings'));
  for (const f of run.findings) {
    const status =
      f.status === 'fixed_verified'
        ? paint(c.green, f.status)
        : f.status === 'manual_review'
          ? paint(c.yellow, f.status)
          : f.status === 'suppressed_context'
            ? paint(c.dim, f.status)
            : paint(c.red, f.status);
    lines.push(`  ${severityBadge(f.severity).padEnd(17)} ${f.ruleId} ${f.filePath}:${f.line} ${status}`);
    lines.push(`      ${f.title}`);
  }
  if (run.findings.length === 0) lines.push('  (none)');

  if (run.combinedDiff) {
    lines.push('');
    lines.push(paint(c.bold, 'Verified patches: run `gateloom export diff ' + run.id + ' -o fix.diff` to save the git diff.'));
  }
  return lines.join('\n');
}

export function hasHighSeverity(run: ScanRun): boolean {
  return run.findings.some(
    (f) => (f.severity === 'critical' || f.severity === 'high') && f.status === 'open'
  );
}
