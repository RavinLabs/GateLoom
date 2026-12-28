import type { Finding } from '../types.js';

export function applyDeterministicWorkflowPatch(content: string, findings: Finding[]): { patched: string; summary: string[]; targeted: string[] } {
  let out = content;
  const summary: string[] = [];
  const targeted: string[] = [];

  const hasGh002 = findings.some((f) => f.ruleId === 'GH-002' && f.status === 'open');
  const hasGh001 = findings.some((f) => f.ruleId === 'GH-001' && f.status === 'open');
  const hasGh003 = findings.some((f) => f.ruleId === 'GH-003' && f.status === 'open');
  const hasGh004 = findings.some((f) => f.ruleId === 'GH-004' && f.status === 'open');
  const gh006s = findings.filter((f) => f.ruleId === 'GH-006' && f.status === 'open' && f.meta?.buildArg);

  if (hasGh002) {
    out = out.replace(/^permissions:[ \t]*write-all[ \t]*$/m, 'permissions:\n  contents: read');
    targeted.push('GH-002');
    summary.push('Replaced `permissions: write-all` with least-privilege `contents: read`');
  } else if (hasGh001) {
    out = `permissions:\n  contents: read\n\n${out}`;
    targeted.push('GH-001');
    summary.push('Added explicit top-level `permissions: { contents: read }`');
  }

  if (hasGh003) {
    out = out.replace(/pull_request_target(\s*:)/g, 'pull_request$1');
    out = out.replace(/^[ \t]*ref:[ \t]*\$\{\{[ \t]*github\.event\.pull_request\.head\.[^}]+\}\}[ \t]*\r?\n?/gm, '');
    targeted.push('GH-003');
    summary.push('Switched `pull_request_target` to `pull_request` and removed untrusted PR head ref checkout');
  }

  if (hasGh004) {
    const lineMatch = out.match(/^(\s*)(run:\s*|\s*)(.*\$\{\{\s*(github\.event\.[^}]+)\s*\}\}.*)$/m);
    if (lineMatch) {
      const expr = lineMatch[4].trim();
      out = out.replace(
        /\$\{\{\s*github\.event\.(issue\.title|issue\.body|pull_request\.title|pull_request\.body|pull_request\.head\.ref|comment\.body|head_commit\.message)\s*\}\}/g,
        '"$UNTRUSTED_EVENT_INPUT"'
      );
      out = out.replace(
        /(-\s*name:[^\n]*\n)(\s*run:)/m,
        `$1        env:\n          UNTRUSTED_EVENT_INPUT: \${{ ${expr} }}\n$2`
      );
      targeted.push('GH-004');
      summary.push('Moved untrusted event expression into `env:` and referenced quoted `"$UNTRUSTED_EVENT_INPUT"`');
    }
  }

  if (gh006s.length > 0) {
    for (const f of gh006s) {
      const argName = f.meta!.buildArg;
      const secretName = f.meta!.secretName ?? argName;
      const id = argName.toLowerCase();
      // Replace build-args line with BuildKit secrets mount guidance
      const argRe = new RegExp(`^(\\s*)${argName}=\\$\\{\\{\\s*secrets\\.${secretName}\\s*\\}\\}\\s*$`, 'gm');
      if (argRe.test(out)) {
        out = out.replace(argRe, `$1# Moved ${argName} to BuildKit secret mount (see secrets: below)`);
        if (/^\s*build-args:/m.test(out) && !/^\s*secrets:/m.test(out)) {
          out = out.replace(/^(\s*)(build-args:)/m, `$1secrets: |\n$1  ${id}=\${{ secrets.${secretName} }}\n$1$2`);
        }
        targeted.push('GH-006');
        summary.push(`Migrated \`secrets.${secretName}\` from \`build-args\` to BuildKit \`secrets:\` mount`);
      }
      // Also handle CLI --build-arg
      const cliRe = new RegExp(`--build-arg\\s+${argName}=\\$\\{\\{\\s*secrets\\.${secretName}\\s*\\}\\}`, 'g');
      if (cliRe.test(out)) {
        out = out.replace(cliRe, `--secret id=${id},env=${argName}`);
        if (!targeted.includes('GH-006')) targeted.push('GH-006');
        summary.push(`Replaced CLI \`--build-arg ${argName}\` with BuildKit \`--secret id=${id}\``);
      }
    }
  }

  return { patched: out, summary, targeted: [...new Set(targeted)] };
}
