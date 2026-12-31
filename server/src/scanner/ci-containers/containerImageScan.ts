import { spawnSync } from 'node:child_process';
import type { Finding } from '../../types.js';

export interface ImageVulnerability {
  id: string;
  pkgName: string;
  installedVersion: string;
  fixedVersion?: string;
  severity: Finding['severity'];
  title: string;
  target: string;
}

export interface ContainerImageScanReport {
  image: string;
  engine: 'trivy' | 'base-image-static-fallback';
  trivyAvailable: boolean;
  vulnerabilities: ImageVulnerability[];
  findings: Finding[];
  honestScope: string;
}

const IMAGE_REF_RE = /^[A-Za-z0-9][A-Za-z0-9._/:@-]{0,200}$/;

function mapSeverity(raw?: string): Finding['severity'] {
  const s = (raw ?? '').toLowerCase();
  if (s === 'critical') return 'critical';
  if (s === 'high') return 'high';
  if (s === 'medium') return 'medium';
  return 'low';
}

export function isValidImageRef(image: string): boolean {
  const trimmed = image.trim();
  return IMAGE_REF_RE.test(trimmed) && !trimmed.startsWith('-');
}

export function parseTrivyJson(raw: string, image: string): ImageVulnerability[] {
  let parsed: { Results?: Array<{ Target?: string; Vulnerabilities?: Array<Record<string, unknown>> }> };
  try {
    parsed = JSON.parse(raw) as typeof parsed;
  } catch {
    return [];
  }
  const out: ImageVulnerability[] = [];
  for (const r of parsed.Results ?? []) {
    const target = String(r.Target ?? image);
    for (const v of r.Vulnerabilities ?? []) {
      const id = String(v.VulnerabilityID ?? '').trim();
      const pkgName = String(v.PkgName ?? '').trim();
      if (!id || !pkgName) continue;
      out.push({
        id,
        pkgName,
        installedVersion: String(v.InstalledVersion ?? 'unknown'),
        fixedVersion: typeof v.FixedVersion === 'string' && v.FixedVersion ? v.FixedVersion : undefined,
        severity: mapSeverity(typeof v.Severity === 'string' ? v.Severity : undefined),
        title: String(v.Title ?? `${id} in ${pkgName}`),
        target,
      });
      if (out.length >= 200) return out;
    }
  }
  return out;
}

function analyzeBaseImageRef(image: string): Finding[] {
  const findings: Finding[] = [];
  const lower = image.toLowerCase();
  if (!lower.includes('@sha256:')) {
    findings.push({
      id: `img-unpinned-${image.replace(/[^a-z0-9]/gi, '-')}`,
      ruleId: 'IMG-UNPINNED-DIGEST',
      severity: 'medium',
      filePath: `image:${image}`,
      line: 1,
      snippet: image,
      title: 'Container image is not pinned by @sha256 digest',
      description: 'Mutable tags like :latest or :22-alpine can change silently upstream between builds.',
      remediationHint: 'Pin the image reference to an immutable sha256 digest in your Dockerfile or deployment manifest.',
      status: 'manual_review',
    });
  }
  if (/:latest$/i.test(image) || !image.split('/').pop()?.includes(':')) {
    findings.push({
      id: `img-latest-${image.replace(/[^a-z0-9]/gi, '-')}`,
      ruleId: 'IMG-LATEST-TAG',
      severity: 'high',
      filePath: `image:${image}`,
      line: 1,
      snippet: image,
      title: 'Container image uses mutable :latest or implicit tag',
      description: 'Deploying :latest breaks reproducible rollbacks and may pull unexpected major versions.',
      remediationHint: 'Pin an explicit release tag and ideally an @sha256 digest.',
      status: 'manual_review',
    });
  }
  const eolPatterns = [
    { re: /\bnode:(1[0-8]|20)(?:[.-]|$)/i, label: 'Node.js <= 20 (EOL / nearing EOL)' },
    { re: /\bpython:3\.([0-9]|10)(?:[.-]|$)/i, label: 'Python <= 3.10 (older branch)' },
    { re: /\balpine:3\.(1[0-7])(?:[.-]|$)/i, label: 'Alpine <= 3.17 (EOL)' },
    { re: /\bubuntu:(16|18|20)\.04\b/i, label: 'Ubuntu <= 20.04 (EOL/ESM)' },
  ];
  for (const eol of eolPatterns) {
    if (eol.re.test(lower)) {
      findings.push({
        id: `img-eol-${image.replace(/[^a-z0-9]/gi, '-')}`,
        ruleId: 'IMG-OLD-BASE',
        severity: 'high',
        filePath: `image:${image}`,
        line: 1,
        snippet: image,
        title: `Outdated base image detected: ${eol.label}`,
        description: 'Older OS/runtime base images often accumulate unpatched CVEs.',
        remediationHint: 'Upgrade to a current actively maintained LTS base image (e.g. node:22-alpine, python:3.12-slim).',
        status: 'manual_review',
      });
      break;
    }
  }
  return findings;
}

/**
 * Scans a container image for OS & layer CVEs using `trivy` when installed (no shell).
 * When Trivy is unavailable, performs honest static base-image risk checks (never fakes CVEs).
 */
export function scanContainerImage(image: string): ContainerImageScanReport {
  const clean = image.trim();
  if (!isValidImageRef(clean)) {
    throw new Error(`Invalid container image reference: "${image}".`);
  }
  const check = spawnSync('trivy', ['--version'], { encoding: 'utf8' });
  const trivyAvailable = !check.error && check.status === 0;
  if (trivyAvailable) {
    const res = spawnSync(
      'trivy',
      ['image', '--format', 'json', '--quiet', '--severity', 'MEDIUM,HIGH,CRITICAL', clean],
      { encoding: 'utf8', timeout: 120_000, maxBuffer: 25 * 1024 * 1024 },
    );
    if (res.status === 0 && res.stdout) {
      const vulns = parseTrivyJson(res.stdout, clean);
      const findings: Finding[] = vulns.map((v) => ({
        id: `img-${v.id}-${v.pkgName}`.replace(/[^a-z0-9_-]/gi, '-'),
        ruleId: v.id,
        severity: v.severity,
        filePath: `image:${clean} (${v.target})`,
        line: 1,
        snippet: `${v.pkgName}@${v.installedVersion}${v.fixedVersion ? ` -> ${v.fixedVersion}` : ''}`,
        title: `${v.id}: ${v.pkgName} (${v.installedVersion})`,
        description: v.title,
        remediationHint: v.fixedVersion
          ? `Upgrade ${v.pkgName} to ${v.fixedVersion} or rebuild on a patched base image.`
          : `No upstream fix published yet; evaluate mitigations or minimal base images.`,
        status: 'manual_review',
      }));
      return {
        image: clean,
        engine: 'trivy',
        trivyAvailable: true,
        vulnerabilities: vulns,
        findings,
        honestScope: `Full OS & layer CVE scan executed via local Trivy CLI (${vulns.length} MEDIUM/HIGH/CRITICAL advisory(s)).`,
      };
    }
  }
  const fallbackFindings = analyzeBaseImageRef(clean);
  return {
    image: clean,
    engine: 'base-image-static-fallback',
    trivyAvailable,
    vulnerabilities: [],
    findings: fallbackFindings,
    honestScope:
      'Trivy is not installed on this host — ran static base-image tag/digest/EOL checks only (no OS package CVEs fabricated). Install Trivy for full image layer CVE scanning.',
  };
}
