/* Deterministic security rules for universal cloud-native, IaC, supply-chain, serverless, secrets, governance, and multi-CI configs. */
import type { FileKind, Finding, ScannedFile } from '../types.js';
import { mkFindingId, snippetAtLine } from './shared.js';

interface PatternRule {
  ruleId: string;
  severity: Finding['severity'];
  pattern: RegExp;
  title: string;
  description: string;
  remediationHint: string;
  status?: Finding['status'];
}

const SECRET_RE = /(?:sk-[a-zA-Z0-9]{20,}|ghp_[a-zA-Z0-9]{30,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/;

const RULES_BY_KIND: Partial<Record<FileKind, PatternRule[]>> = {
  kubernetes: [
    {
      ruleId: 'K8S-001',
      severity: 'high',
      pattern: /\bprivileged\s*:\s*true\b/i,
      title: 'Privileged Kubernetes container enabled',
      description: 'Running a container in privileged mode grants broad host kernel access.',
      remediationHint: 'Set securityContext.privileged to false and drop unnecessary capabilities.',
    },
    {
      ruleId: 'K8S-002',
      severity: 'high',
      pattern: /\bhostNetwork\s*:\s*true\b/i,
      title: 'Pod shares host network namespace',
      description: 'hostNetwork: true exposes host loopback services and reduces pod isolation.',
      remediationHint: 'Remove hostNetwork: true unless strictly required by a CNI or node agent.',
    },
    {
      ruleId: 'K8S-003',
      severity: 'medium',
      pattern: /\brunAsUser\s*:\s*0\b/i,
      title: 'Container configured to run as root (UID 0)',
      description: 'Running as UID 0 increases container escape and lateral movement impact.',
      remediationHint: 'Set runAsNonRoot: true and a non-zero runAsUser (e.g. 10001).',
    },
    {
      ruleId: 'K8S-004',
      severity: 'high',
      pattern: /\bimage\s*:\s*[^\s"']+:latest\b/i,
      title: 'Unpinned :latest container image tag',
      description: 'Using :latest makes deployments non-reproducible and vulnerable to unexpected tag changes.',
      remediationHint: 'Pin the image to an explicit version tag or immutable SHA-256 digest.',
      status: 'manual_review',
    },
  ],
  iac: [
    {
      ruleId: 'IAC-001',
      severity: 'high',
      pattern: /0\.0\.0\.0\/0/,
      title: 'Public CIDR 0.0.0.0/0 network rule detected',
      description: 'Allowing ingress from 0.0.0.0/0 exposes services to the entire public internet.',
      remediationHint: 'Restrict cidr_blocks to trusted VPN/corporate ranges or private subnets.',
      status: 'manual_review',
    },
    {
      ruleId: 'IAC-002',
      severity: 'critical',
      pattern: /\bacl\s*=\s*["']public-read(?:-write)?["']/i,
      title: 'Public storage bucket ACL configured',
      description: 'public-read or public-read-write ACL exposes bucket objects to anonymous internet access.',
      remediationHint: 'Use private ACL and enable block-public-access policies.',
    },
    {
      ruleId: 'IAC-003',
      severity: 'high',
      pattern: /\\?"(?:Action|Resource)\\?"\s*:\s*\\?"\*\\?"|actions?\s*=\s*\[\s*"\*"\s*\]/i,
      title: 'Wildcard IAM permission (*) detected',
      description: 'Granting wildcard actions or resources violates least-privilege security principles.',
      remediationHint: 'Scope IAM policies to the exact actions and resource ARNs required.',
    },
    {
      ruleId: 'IAC-004',
      severity: 'critical',
      pattern: SECRET_RE,
      title: 'Potential hardcoded credential in IaC config',
      description: 'Hardcoding keys or secrets in infrastructure templates risks permanent VCS exposure.',
      remediationHint: 'Move credentials to a secrets manager (AWS Secrets Manager, Vault, KMS) or runtime variables.',
    },
  ],
  serverless: [
    {
      ruleId: 'SRV-001',
      severity: 'medium',
      pattern: /Access-Control-Allow-Origin["']?\s*(?:,\s*["']value["']\s*)?[:=]\s*["']\*["']|\bcors\s*:\s*true\b/i,
      title: 'Permissive wildcard CORS configuration',
      description: 'Allowing any origin to call API endpoints can expose data in cross-origin contexts.',
      remediationHint: 'Restrict CORS allowed origins to explicit production domains.',
    },
    {
      ruleId: 'SRV-002',
      severity: 'medium',
      pattern: /\bhttp:\/\/(?!localhost|127\.0\.0\.1)[^\s"']+/i,
      title: 'Insecure HTTP endpoint in serverless/edge config',
      description: 'Plain HTTP origins or rewrites expose traffic to interception and tampering.',
      remediationHint: 'Switch upstream/rewrite URLs to HTTPS.',
    },
    {
      ruleId: 'SRV-003',
      severity: 'critical',
      pattern: SECRET_RE,
      title: 'Potential hardcoded secret in serverless/edge config',
      description: 'Secrets checked into deployment configs can leak through repository history or logs.',
      remediationHint: 'Store secret values in platform environment secrets (encrypted) instead of config files.',
    },
  ],
  supply_chain: [
    {
      ruleId: 'PKG-001',
      severity: 'medium',
      pattern: /"\s*(?:\*|latest)\s*"/,
      title: 'Unpinned dependency version (* or latest)',
      description: 'Wildcard or latest dependency specifiers break reproducible builds and increase supply-chain risk.',
      remediationHint: 'Pin exact versions or bounded semver ranges and commit lockfiles.',
      status: 'manual_review',
    },
    {
      ruleId: 'PKG-002',
      severity: 'medium',
      pattern: /"(?:preinstall|postinstall|install)"\s*:\s*"[^"]*(?:curl|wget|bash|sh\s+-c|powershell)/i,
      title: 'Lifecycle script downloads or executes shell commands',
      description: 'Install lifecycle scripts invoking curl/wget/shell are a common supply-chain attack vector.',
      remediationHint: 'Review the script carefully and avoid fetching remote executables during install.',
      status: 'manual_review',
    },
    {
      ruleId: 'PKG-003',
      severity: 'high',
      pattern: /\bhttp:\/\/(?!localhost|127\.0\.0\.1)[^\s"']+/i,
      title: 'Insecure HTTP URL in package manifest',
      description: 'Non-TLS registry or repository URLs expose installs to downgrade or MITM tampering.',
      remediationHint: 'Use HTTPS registry and package URLs.',
    },
  ],
  secrets_headers: [
    {
      ruleId: 'SEC-001',
      severity: 'critical',
      pattern: SECRET_RE,
      title: 'Potential hardcoded secret or private key',
      description: 'A pattern resembling a live API key, access token, or private key was detected.',
      remediationHint: 'Rotate the credential immediately and replace it with an environment variable reference.',
    },
    {
      ruleId: 'SEC-002',
      severity: 'high',
      pattern: /ssl_verify\s+off|rejectUnauthorized\s*:\s*false|tls_insecure_skip_verify\s*:\s*true/i,
      title: 'TLS certificate verification disabled',
      description: 'Disabling TLS verification allows man-in-the-middle interception of traffic.',
      remediationHint: 'Re-enable TLS certificate validation and install proper CA certificates.',
    },
  ],
  governance: [
    {
      ruleId: 'GOV-001',
      severity: 'low',
      pattern: /"strict"\s*:\s*false/i,
      title: 'TypeScript strict mode disabled',
      description: 'Disabling strict type checking increases the likelihood of runtime null/type bugs.',
      remediationHint: 'Enable "strict": true in tsconfig.json where practical.',
    },
    {
      ruleId: 'GOV-002',
      severity: 'low',
      pattern: /"noImplicitAny"\s*:\s*false/i,
      title: 'noImplicitAny disabled in tsconfig.json',
      description: 'Implicit any weakens compile-time safety guarantees across the codebase.',
      remediationHint: 'Enable "noImplicitAny": true to catch untyped values early.',
    },
  ],
  ci_config: [
    {
      ruleId: 'CI-001',
      severity: 'high',
      pattern: /curl\s+[^|\n]*\|\s*(?:ba)?sh/i,
      title: 'Piping remote script directly into shell',
      description: 'Downloading and executing remote scripts without checksum verification risks arbitrary code execution.',
      remediationHint: 'Download to a file, verify SHA-256 checksum, then execute.',
    },
    {
      ruleId: 'CI-002',
      severity: 'critical',
      pattern: SECRET_RE,
      title: 'Potential hardcoded secret in CI configuration',
      description: 'Credentials should never be stored directly inside CI pipeline YAML or Jenkinsfiles.',
      remediationHint: 'Use CI platform encrypted secrets and rotate any exposed token.',
    },
  ],
};

export function scanUniversalFile(filePath: string, content: string, kind: FileKind): { file: ScannedFile; findings: Finding[] } {
  const lines = content.split(/\r?\n/);
  const baseLower = filePath.toLowerCase().split('/').pop() ?? '';
  const isLockfile =
    baseLower === 'package-lock.json' ||
    baseLower === 'pnpm-lock.yaml' ||
    baseLower === 'yarn.lock' ||
    baseLower === 'bun.lock' ||
    baseLower === 'go.sum' ||
    baseLower === 'cargo.lock';
  const rules = (RULES_BY_KIND[kind] ?? []).filter((r) => !(isLockfile && r.ruleId === 'PKG-001'));
  const findings: Finding[] = [];
  let syntaxValid = true;
  let syntaxError: string | undefined;

  if (filePath.toLowerCase().endsWith('.json')) {
    try {
      JSON.parse(content);
    } catch (err) {
      syntaxValid = false;
      syntaxError = err instanceof Error ? err.message : 'Invalid JSON';
    }
  }

  for (let i = 0; i < lines.length; i += 1) {
    const lineNo = i + 1;
    const text = lines[i];
    if (!text.trim()) continue;
    for (const rule of rules) {
      if (rule.pattern.test(text)) {
        findings.push({
          id: mkFindingId(rule.ruleId, filePath, lineNo),
          ruleId: rule.ruleId,
          severity: rule.severity,
          filePath,
          line: lineNo,
          snippet: snippetAtLine(lines, lineNo),
          title: rule.title,
          description: rule.description,
          status: rule.status ?? 'open',
          remediationHint: rule.remediationHint,
        });
      }
    }
  }

  return {
    file: { path: filePath, kind, content, syntaxValid, syntaxError },
    findings,
  };
}
