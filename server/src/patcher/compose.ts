import type { Finding } from '../types.js';

export function applyDeterministicComposePatch(content: string, findings: Finding[]): { patched: string; summary: string[]; targeted: string[] } {
  let out = content;
  const summary: string[] = [];
  const targeted: string[] = [];

  const publicDbPorts = findings.filter((f) => f.ruleId === 'DC-004' && f.status === 'open');
  if (publicDbPorts.length > 0) {
    out = out.replace(/^(\s*-\s*["']?)(?:0\.0\.0\.0:)?((?:5432|3306|6379|27017):\d+["']?\s*)$/gm, '$1127.0.0.1:$2');
    targeted.push('DC-004');
    summary.push('Restricted database port bindings to loopback (`127.0.0.1`)');
  }

  return { patched: out, summary, targeted: [...new Set(targeted)] };
}
