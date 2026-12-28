import type { Finding } from '../types.js';

export function applyDeterministicDockerfilePatch(content: string, findings: Finding[]): { patched: string; summary: string[]; targeted: string[] } {
  let out = content;
  const summary: string[] = [];
  const targeted: string[] = [];

  const df003s = findings.filter((f) => f.ruleId === 'DF-003' && f.status === 'open');
  const hasDf001 = findings.some((f) => f.ruleId === 'DF-001' && f.status === 'open');
  const hasDf006 = findings.some((f) => f.ruleId === 'DF-006' && f.status === 'open');

  if (df003s.length > 0) {
    for (const f of df003s) {
      const name = f.meta?.argName;
      if (!name) continue;
      if (f.meta?.instruction === 'ARG') {
        const re = new RegExp(`^ARG\\s+${name}(?:=.*)?$`, 'gmi');
        out = out.replace(re, `# REMOVED insecure ARG ${name} — mount via: RUN --mount=type=secret,id=${name.toLowerCase()}`);
      } else if (f.meta?.instruction === 'ENV') {
        const re = new RegExp(`^ENV\\s+${name}(?:\\s*=\\s*|\\s+).*$`, 'gmi');
        out = out.replace(re, `# REMOVED secret ENV ${name} — inject at runtime instead of baking into image`);
      }
      targeted.push('DF-003');
      summary.push(`Removed insecure ${f.meta?.instruction ?? 'secret'} \`${name}\` from Dockerfile image layer`);
    }
  }

  if (hasDf006) {
    out = out.replace(/chmod\s+(-R\s+)?777\b/gi, 'chmod $1755');
    targeted.push('DF-006');
    summary.push('Tightened `chmod 777` to `chmod 755`');
  }

  if (hasDf001) {
    const userBlock = `\n# Added non-root runtime user (verify file ownership for your app)\nRUN addgroup --system appgroup 2>/dev/null || addgroup -S appgroup \\\n && adduser --system --ingroup appgroup appuser 2>/dev/null || adduser -S appuser -G appgroup\nUSER appuser\n`;
    const cmdIdx = out.search(/^(CMD|ENTRYPOINT)\b/m);
    if (cmdIdx >= 0) {
      out = out.slice(0, cmdIdx) + userBlock + '\n' + out.slice(cmdIdx);
    } else {
      out = out.trimEnd() + '\n' + userBlock;
    }
    targeted.push('DF-001');
    summary.push('Added non-root `USER appuser` before container startup command');
  }

  return { patched: out, summary, targeted: [...new Set(targeted)] };
}
