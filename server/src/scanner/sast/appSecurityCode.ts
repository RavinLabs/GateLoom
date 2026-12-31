import type { Finding, ScannedFileInput } from '../../types.js';

const CODE_EXT_RE = /\.(ts|tsx|js|jsx|mjs|cjs)$/i;

interface PatternRule {
  ruleId: string;
  severity: Finding['severity'];
  title: string;
  re: RegExp;
  explanation: string;
  remediation: string;
  redact?: boolean;
}

const CODE_RULES: PatternRule[] = [
  {
    ruleId: 'APP-TLS-DISABLED',
    severity: 'high',
    title: 'TLS certificate verification disabled',
    re: /rejectUnauthorized\s*:\s*false/,
    explanation: 'Disabling TLS verification allows man-in-the-middle attackers to intercept encrypted traffic.',
    remediation: 'Remove rejectUnauthorized: false or configure a proper CA trust bundle.',
  },
  {
    ruleId: 'APP-CORS-WILDCARD',
    severity: 'medium',
    title: 'Wildcard CORS origin configured',
    re: /Access-Control-Allow-Origin['"]?\s*[:=,]\s*['"]\*['"]/,
    explanation: 'Wildcard CORS allows arbitrary websites to read API responses unless strictly public non-authenticated data.',
    remediation: 'Restrict Access-Control-Allow-Origin to an explicit allowlist of trusted origins.',
  },
  {
    ruleId: 'APP-EVAL',
    severity: 'high',
    title: 'Dynamic code execution detected (eval / new Function)',
    re: /\b(eval\s*\(|new\s+Function\s*\()/,
    explanation: 'Evaluating strings as code introduces severe arbitrary code execution risks if any input reaches it.',
    remediation: 'Replace dynamic evaluation with safe structured parsing or explicit lookup maps.',
  },
  {
    ruleId: 'APP-HTML-INJECTION',
    severity: 'medium',
    title: 'Direct raw HTML injection (dangerouslySetInnerHTML)',
    re: /dangerouslySetInnerHTML\s*=/,
    explanation: 'Injecting unsanitized HTML into the DOM exposes the app to cross-site scripting (XSS).',
    remediation: 'Render plain JSX text or sanitize strictly with DOMPurify before injection.',
  },
  {
    ruleId: 'APP-SECRET-LITERAL',
    severity: 'critical',
    title: 'Potential hardcoded secret literal detected',
    re: /\b(api[_-]?key|secret|private[_-]?key|access[_-]?token)\s*[:=]\s*['"](sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})['"]/i,
    explanation: 'A token-like credential literal appears hardcoded in source or config code.',
    remediation: 'Move credentials to environment variables or a secret manager and rotate the exposed key immediately.',
    redact: true,
  },
];

export interface RepoCoverageSummary {
  totalTreeFiles: number;
  scannedFiles: number;
  hasCiWorkflows: boolean;
  hasCodeowners: boolean;
  hasSecurityPolicy: boolean;
  hasLockfile: boolean;
  detectedStacks: string[];
}

/**
 * Fast deterministic checks for application security code & framework configs
 * (e.g. next.config.*, src/middleware.ts, src/core/security/*.ts).
 */
export function scanAppSecurityFiles(inputs: ScannedFileInput[]): Finding[] {
  const findings: Finding[] = [];
  for (const file of inputs) {
    if (!CODE_EXT_RE.test(file.path)) continue;
    // Skip rule-definition files so prose remediation strings don't self-trigger
    if (file.path.replace(/\\/g, '/').endsWith('scanner/appSecurityCode.ts')) continue;
    const usesDomPurify = /dompurify/i.test(file.content);
    const lines = file.content.split(/\r?\n/);
    for (let idx = 0; idx < lines.length; idx++) {
      const lineText = lines[idx];
      const trimmed = lineText.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*')) continue;
      for (const rule of CODE_RULES) {
        if (rule.ruleId === 'APP-HTML-INJECTION' && usesDomPurify) continue;
        if (!rule.re.test(lineText)) continue;
        findings.push({
          id: `${rule.ruleId}-${file.path.replace(/[^a-z0-9]/gi, '-')}-${idx + 1}`,
          ruleId: rule.ruleId,
          severity: rule.severity,
          title: rule.title,
          filePath: file.path,
          line: idx + 1,
          snippet: rule.redact ? '[redacted potential secret]' : trimmed.slice(0, 120),
          description: rule.explanation,
          remediationHint: rule.remediation,
          status: 'manual_review',
        });
      }
    }
  }
  return findings;
}

/**
 * Emits honest repo-level governance posture findings when critical DevSecOps
 * baselines (CI workflows, CODEOWNERS) are missing from the full Git tree.
 */
export function buildPostureFindings(coverage: RepoCoverageSummary): Finding[] {
  const findings: Finding[] = [];
  if (!coverage.hasCiWorkflows) {
    findings.push({
      id: 'gov-no-ci-workflows',
      ruleId: 'GOV-NO-CI',
      severity: 'medium',
      title: 'No GitHub Actions CI/CD workflows detected',
      filePath: '.github/workflows/',
      line: 1,
      snippet: '0 workflow files found in repository tree',
      description: 'Without automated CI workflows, pull requests are not automatically tested, typechecked, or security-scanned before merge.',
      remediationHint: 'Add a .github/workflows/ci.yml workflow running build, tests, and GateLoom / dependency audits on every PR.',
      status: 'manual_review',
    });
  }
  if (!coverage.hasCodeowners) {
    findings.push({
      id: 'gov-no-codeowners',
      ruleId: 'GOV-NO-CODEOWNERS',
      severity: 'low',
      title: 'Missing CODEOWNERS file',
      filePath: '.github/CODEOWNERS',
      line: 1,
      snippet: 'No CODEOWNERS file in repository',
      description: 'Critical security, auth, and CI paths have no required reviewer ownership defined.',
      remediationHint: 'Add .github/CODEOWNERS assigning reviewers to security-sensitive files and workflow configs.',
      status: 'manual_review',
    });
  }
  return findings;
}
