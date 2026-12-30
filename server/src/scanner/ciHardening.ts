import type { Finding, ScannedFileInput } from '../types.js';

export interface CiHardeningReport {
  workflowsScanned: number;
  findings: Finding[];
  suggestedEndpoints: string[];
  hardenRunnerSnippet: string;
  honestScope: string;
}

/**
 * Audit GitHub Actions workflows for runner egress & build-tampering resilience
 * and generate a ready-to-use StepSecurity Harden-Runner / least-privilege snippet.
 */
export function analyzeCiRunnerHardening(files: ScannedFileInput[]): CiHardeningReport {
  const workflows = files.filter((f) => /(^|\/)\.github\/workflows\/.+\.ya?ml$/i.test(f.path.replace(/\\/g, '/')));
  const findings: Finding[] = [];
  const endpoints = new Set<string>(['api.github.com:443', 'github.com:443']);

  for (const wf of workflows) {
    const p = wf.path.replace(/\\/g, '/');
    const content = wf.content;

    if (/npm\s+(?:ci|install|test|run)|node/i.test(content)) endpoints.add('registry.npmjs.org:443');
    if (/pip\s+install|python|pytest/i.test(content)) endpoints.add('pypi.org:443');
    if (/docker\s+(?:build|push|login)|build-push-action/i.test(content)) endpoints.add('registry-1.docker.io:443');
    if (/go\s+(?:build|test|mod)/i.test(content)) endpoints.add('proxy.golang.org:443');

    // 1. Missing runner egress hardening
    if (!/step-security\/harden-runner/i.test(content)) {
      findings.push({
        id: `ci-harden-egress-${p}`,
        ruleId: 'CI-HARDEN-NO-EGRESS-POLICY',
        severity: 'medium',
        filePath: p,
        line: 1,
        snippet: p,
        title: 'Workflow has no CI runner egress monitoring/blocking',
        description: 'Without egress controls (e.g. step-security/harden-runner), a compromised build step can exfiltrate secrets outbound.',
        remediationHint: 'Add step-security/harden-runner as the first step in each job (mode: audit, then block).',
        status: 'manual_review',
      });
    }

    // 2. actions/checkout without persist-credentials: false
    if (/actions\/checkout@/i.test(content) && !/persist-credentials\s*:\s*false/i.test(content)) {
      findings.push({
        id: `ci-harden-persist-${p}`,
        ruleId: 'CI-HARDEN-PERSIST-CREDS',
        severity: 'medium',
        filePath: p,
        line: 1,
        snippet: 'uses: actions/checkout@...',
        title: 'actions/checkout leaves git credentials persisted on disk',
        description: 'Default persist-credentials: true allows later compromised steps to push commits/tags using the workflow token.',
        remediationHint: 'Set `with: { persist-credentials: false }` on actions/checkout.',
        status: 'open',
      });
    }

    // 3. Missing timeout-minutes
    if (!/timeout-minutes\s*:/i.test(content)) {
      findings.push({
        id: `ci-harden-timeout-${p}`,
        ruleId: 'CI-HARDEN-NO-TIMEOUT',
        severity: 'low',
        filePath: p,
        line: 1,
        snippet: 'jobs:',
        title: 'Workflow job omits timeout-minutes',
        description: 'Jobs without timeout-minutes default to 360 minutes, risking runaway runner costs or stuck compromised builds.',
        remediationHint: 'Add `timeout-minutes: 15` (or appropriate bound) to every job.',
        status: 'open',
      });
    }

    // 4. Remote script execution in CI
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/\b(?:curl|wget)\b[^|]*\|\s*(?:sh|bash)\b/i.test(line)) {
        findings.push({
          id: `ci-harden-remote-${p}-${i + 1}`,
          ruleId: 'CI-HARDEN-REMOTE-EXEC',
          severity: 'high',
          filePath: p,
          line: i + 1,
          snippet: line.trim().slice(0, 140),
          title: 'Remote curl/wget piped directly to shell in CI',
          description: 'Executing unverified remote scripts mid-build exposes the runner to supply-chain tampering.',
          remediationHint: 'Download to a file, verify its SHA-256 checksum, then execute.',
          status: 'open',
        });
      }
      if (/>>?\s*\$?\{?GITHUB_(?:ENV|PATH)\}?/.test(line) && /\$\{\{\s*github\.event\./.test(line)) {
        findings.push({
          id: `ci-harden-envinj-${p}-${i + 1}`,
          ruleId: 'CI-HARDEN-ENV-INJECTION',
          severity: 'critical',
          filePath: p,
          line: i + 1,
          snippet: line.trim().slice(0, 140),
          title: 'Untrusted github.event interpolation written to GITHUB_ENV/PATH',
          description: 'Attackers can inject arbitrary env vars or hijack PATH for all subsequent steps in the runner.',
          remediationHint: 'Validate/sanitize untrusted input or pass through a quoted step env var instead.',
          status: 'open',
        });
      }
    }
  }

  const endpointList = [...endpoints].sort();
  const hardenRunnerSnippet = [
    '# Paste as the FIRST step in each job (switch audit -> block after reviewing logs):',
    '- name: Harden GitHub Actions Runner (egress & tamper guard)',
    '  uses: step-security/harden-runner@v2 # pin to full commit SHA in production',
    '  with:',
    '    egress-policy: audit',
    '    allowed-endpoints: >',
    ...endpointList.map((e) => `      ${e}`),
    '- uses: actions/checkout@v4 # pin to full commit SHA in production',
    '  with:',
    '    persist-credentials: false',
  ].join('\n');

  return {
    workflowsScanned: workflows.length,
    findings,
    suggestedEndpoints: endpointList,
    hardenRunnerSnippet,
    honestScope:
      'Static workflow hardening audit + ready-to-deploy Harden-Runner egress policy generator. GateLoom itself does NOT run an agent inside ephemeral GitHub Actions runners.',
  };
}
