import type { Finding, ScannedFile } from '../../types.js';
import { mkFindingId, snippetAtLine } from '../shared.js';
import type { ScanFileResult } from '../index.js';
export function scanDockerfile(filePath: string, content: string): ScanFileResult {
  const lines = content.split(/\r?\n/);
  const findings: Finding[] = [];
  let hasFrom = false;
  let hasUser = false;
  let lastUserValue = '';
  let hasHealthcheck = false;
  lines.forEach((raw, idx) => {
    const lineNum = idx + 1;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const fromMatch = trimmed.match(/^FROM\s+(?:--[^\s]+\s+)?([^\s]+)/i);
    if (fromMatch) {
      hasFrom = true;
      // New build stage: USER from a previous stage does not carry over.
      hasUser = false;
      lastUserValue = '';
      const image = fromMatch[1];
      const isPinnedDigest = image.includes('@sha256:');
      const isLatest = image.endsWith(':latest');
      const hasTag = image.includes(':') && !image.startsWith('$');
      if (image !== 'scratch' && !isPinnedDigest && (isLatest || !hasTag)) {
        findings.push({
          id: mkFindingId('DF-002', filePath, lineNum),
          ruleId: 'DF-002',
          severity: 'medium',
          filePath,
          line: lineNum,
          snippet: trimmed.slice(0, 160),
          title: `Unpinned base image (${image})`,
          description:
            'Using `:latest` or an untagged base image makes builds non-reproducible and pulls upstream changes without review.',
          status: 'open',
          remediationHint:
            'Pin to a verified immutable image digest (`@sha256:...`). Gateloom never fabricates digests, so digest pinning requires manual_review.',
          meta: { image },
        });
      }
    }
    const userMatch = trimmed.match(/^USER\s+([^\s]+)/i);
    if (userMatch) {
      hasUser = true;
      lastUserValue = userMatch[1].toLowerCase();
    }
    if (/^HEALTHCHECK\s+/i.test(trimmed)) {
      hasHealthcheck = true;
    }
    // DF-003: Secret-like ARG/ENV
    const argMatch = trimmed.match(/^ARG\s+([A-Za-z_][A-Za-z0-9_]*)(?:=(.*))?/i);
    if (argMatch && /(TOKEN|SECRET|PASSWORD|API_KEY|PRIVATE_KEY|CREDENTIAL)/i.test(argMatch[1])) {
      findings.push({
        id: mkFindingId('DF-003', filePath, lineNum, argMatch[1]),
        ruleId: 'DF-003',
        severity: 'high',
        filePath,
        line: lineNum,
        snippet: trimmed.slice(0, 160),
        title: `Sensitive ARG declared (${argMatch[1]})`,
        description:
          `Declaring \`ARG ${argMatch[1]}\` lets secrets enter Docker build history and image layer metadata.`,
        status: 'open',
        remediationHint: 'Replace `ARG` secret handling with BuildKit `RUN --mount=type=secret,...`.',
        meta: { argName: argMatch[1], instruction: 'ARG' },
      });
    }
    const envMatch = trimmed.match(/^ENV\s+([A-Za-z_][A-Za-z0-9_]*)(?:\s*=\s*|\s+)(.+)/i);
    if (envMatch && /(TOKEN|SECRET|PASSWORD|API_KEY|PRIVATE_KEY|CREDENTIAL)/i.test(envMatch[1])) {
      findings.push({
        id: mkFindingId('DF-003', filePath, lineNum, `ENV:${envMatch[1]}`),
        ruleId: 'DF-003',
        severity: 'critical',
        filePath,
        line: lineNum,
        snippet: trimmed.slice(0, 160),
        title: `Sensitive value persisted in ENV (${envMatch[1]})`,
        description:
          `Setting \`ENV ${envMatch[1]}\` bakes the credential directly into the final container image and runtime environment.`,
        status: 'open',
        remediationHint: 'Remove secret from `ENV`; inject at runtime or use BuildKit secret mounts only during build.',
        meta: { argName: envMatch[1], instruction: 'ENV' },
      });
    }
    // DF-006: chmod 777
    if (/chmod\s+(-R\s+)?777\b/i.test(trimmed)) {
      findings.push({
        id: mkFindingId('DF-006', filePath, lineNum),
        ruleId: 'DF-006',
        severity: 'medium',
        filePath,
        line: lineNum,
        snippet: trimmed.slice(0, 160),
        title: 'World-writable permissions (chmod 777)',
        description: 'Granting 777 permissions allows any user inside the container to modify executable or sensitive files.',
        status: 'open',
        remediationHint: 'Use least-privilege permissions such as `chmod 755` or `chown` to the non-root runtime user.',
      });
    }
    // DF-004: ADD remote URL
    if (/^ADD\s+https?:\/\//i.test(trimmed)) {
      findings.push({
        id: mkFindingId('DF-004', filePath, lineNum),
        ruleId: 'DF-004',
        severity: 'medium',
        filePath,
        line: lineNum,
        snippet: trimmed.slice(0, 160),
        title: 'ADD downloads remote URL without checksum verification',
        description: 'ADD fetches remote resources implicitly during image build without integrity checking.',
        status: 'open',
        remediationHint: 'Use `curl`/`wget` with explicit SHA-256 verification inside a `RUN` step or commit the verified artifact.',
      });
    }
  });
  if (!hasFrom) {
    return {
      file: {
        path: filePath,
        kind: 'dockerfile',
        content,
        syntaxValid: false,
        syntaxError: 'Dockerfile missing required FROM instruction',
      },
      findings,
    };
  }
  // DF-001: Running as root
  if (!hasUser || lastUserValue === 'root' || lastUserValue === '0') {
    findings.push({
      id: mkFindingId('DF-001', filePath, lines.length),
      ruleId: 'DF-001',
      severity: 'high',
      filePath,
      line: Math.max(1, lines.length),
      snippet: snippetAtLine(lines, Math.max(1, lines.length)),
      title: 'Container runs as root user',
      description: 'No non-root `USER` instruction is active in the final stage. Compromise inside the container yields root UID 0.',
      status: 'open',
      remediationHint: 'Add a dedicated non-root user and switch via `USER appuser` before CMD/ENTRYPOINT.',
    });
  }
  // DF-005: Missing HEALTHCHECK (advisory low)
  if (!hasHealthcheck) {
    findings.push({
      id: mkFindingId('DF-005', filePath, 1),
      ruleId: 'DF-005',
      severity: 'low',
      filePath,
      line: 1,
      snippet: snippetAtLine(lines, 1),
      title: 'Missing HEALTHCHECK instruction',
      description: 'Adding a HEALTHCHECK helps orchestrators detect unresponsive containers.',
      status: 'open',
      remediationHint: 'Add a lightweight `HEALTHCHECK` matching your app port/endpoint (manual_review — app-specific).',
    });
  }
  return {
    file: { path: filePath, kind: 'dockerfile', content, syntaxValid: true },
    findings,
  };
}
