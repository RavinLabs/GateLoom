import { scanUrlSecurityHeaders, validatePublicHttpUrl } from '../../browser/browserScanner.js';
import type { Finding } from '../../types.js';

export interface ExposedEndpointCheck {
  path: string;
  url: string;
  status: number | null;
  exposed: boolean;
  severity: Finding['severity'];
  label: string;
}

export interface RuntimeProbeReport {
  targetUrl: string;
  grade: string;
  score: number;
  https: boolean;
  durationMs: number;
  headerIssues: Array<{ id: string; label: string; status: string; detail: string; remediation: string }>;
  exposedEndpoints: ExposedEndpointCheck[];
  findings: Finding[];
  honestScope: string;
}

const SENSITIVE_PROBES: Array<{ path: string; severity: Finding['severity']; label: string }> = [
  { path: '/.env', severity: 'critical', label: 'Environment secret file (.env)' },
  { path: '/.git/HEAD', severity: 'critical', label: 'Git repository metadata (.git/HEAD)' },
  { path: '/actuator/env', severity: 'high', label: 'Spring Boot Actuator env dump' },
  { path: '/metrics', severity: 'medium', label: 'Unauthenticated Prometheus metrics endpoint' },
  { path: '/debug/vars', severity: 'medium', label: 'Go expvar runtime debug endpoint' },
  { path: '/swagger.json', severity: 'low', label: 'Public OpenAPI/Swagger schema' },
];

/**
 * Verifies that an HTTP 200 response actually matches the sensitive artifact's
 * signature so SPA fallbacks, custom 404s, and HTML pages (e.g. github.com/metrics)
 * never trigger false-positive RT-EXPOSED-ENDPOINT alerts.
 */
export function matchesExposedSignature(probePath: string, contentType: string, bodySample: string): boolean {
  const ct = contentType.toLowerCase();
  const sample = bodySample.slice(0, 8192);
  const trimmed = sample.trimStart();
  if (!trimmed) return false;
  if (ct.includes('text/html') || /^<!doctype html|^<html/i.test(trimmed)) return false;

  switch (probePath) {
    case '/.env':
      return /^[A-Z_][A-Z0-9_]{1,}\s*=/m.test(sample);
    case '/.git/HEAD':
      return /^(ref:\s*refs\/|[0-9a-f]{40}\b)/i.test(trimmed);
    case '/actuator/env':
      return (ct.includes('json') || trimmed.startsWith('{')) && /"(propertySources|activeProfiles)"\s*:/.test(sample);
    case '/metrics':
      return /^#\s*(HELP|TYPE)\s+[a-zA-Z_:][a-zA-Z0-9_:]*\s/m.test(sample)
        || /^[a-zA-Z_:][a-zA-Z0-9_:]*(\{[^}]*\})?\s+[-+]?[0-9]+(\.[0-9]+)?([eE][-+]?[0-9]+)?\s*$/m.test(sample);
    case '/debug/vars':
      return (ct.includes('json') || trimmed.startsWith('{')) && /"(cmdline|memstats)"\s*:/.test(sample);
    case '/swagger.json':
      return (ct.includes('json') || trimmed.startsWith('{')) && /"(openapi|swagger)"\s*:/.test(sample);
    default:
      return false;
  }
}

/**
 * SSRF-safe live runtime surface probe (HTTP/TLS posture + accidental public exposure checks).
 * Honest scope: agentless HTTP-only check — does NOT run kernel eBPF probes or cloud IAM crawlers.
 */
export async function runRuntimeSurfaceProbe(rawUrl: string): Promise<RuntimeProbeReport> {
  const safeUrl = validatePublicHttpUrl(rawUrl);
  const origin = safeUrl.origin;
  const headerReport = await scanUrlSecurityHeaders(safeUrl.href);

  const exposedEndpoints = await Promise.all(
    SENSITIVE_PROBES.map(async (probe): Promise<ExposedEndpointCheck> => {
      const target = `${origin}${probe.path}`;
      try {
        const res = await fetch(target, {
          method: 'GET',
          redirect: 'manual',
          signal: AbortSignal.timeout(4_000),
          headers: { 'User-Agent': 'GateLoom-RuntimeProbe/0.57' },
        });
        const ct = (res.headers.get('content-type') ?? '').toLowerCase();
        let exposed = false;
        if (res.status === 200) {
          const bodySample = (await res.text()).slice(0, 8192);
          exposed = matchesExposedSignature(probe.path, ct, bodySample);
        }
        return { path: probe.path, url: target, status: res.status, exposed, severity: probe.severity, label: probe.label };
      } catch {
        return { path: probe.path, url: target, status: null, exposed: false, severity: probe.severity, label: probe.label };
      }
    }),
  );

  const findings: Finding[] = [];
  for (const check of headerReport.checks) {
    if (check.status === 'fail' || check.status === 'warn') {
      findings.push({
        id: `rt-hdr-${check.id}`,
        ruleId: `RT-HDR-${check.id.toUpperCase()}`,
        severity: check.status === 'fail' ? 'high' : 'low',
        filePath: headerReport.finalUrl,
        line: 1,
        snippet: `${check.label}: ${check.status.toUpperCase()}`,
        title: `Runtime header issue: ${check.label}`,
        description: check.detail,
        remediationHint: check.remediation || 'Configure this security header at your reverse proxy or CDN.',
        status: 'manual_review',
      });
    }
  }
  for (const ep of exposedEndpoints) {
    if (!ep.exposed) continue;
    findings.push({
      id: `rt-exp-${ep.path.replace(/[^a-z0-9]/gi, '-')}`,
      ruleId: 'RT-EXPOSED-ENDPOINT',
      severity: ep.severity,
      filePath: ep.url,
      line: 1,
      snippet: `HTTP ${ep.status} ${ep.path}`,
      title: `Publicly exposed runtime path: ${ep.label}`,
      description: `GET ${ep.url} returned HTTP 200 with a non-HTML response, suggesting ${ep.label} may be publicly reachable.`,
      remediationHint: `Block public access to ${ep.path} at your reverse proxy, ingress, or firewall immediately.`,
      status: 'manual_review',
    });
  }

  return {
    targetUrl: headerReport.finalUrl,
    grade: headerReport.grade,
    score: headerReport.score,
    https: headerReport.https,
    durationMs: headerReport.durationMs,
    headerIssues: headerReport.checks
      .filter((c) => c.status !== 'pass')
      .map((c) => ({ id: c.id, label: c.label, status: c.status, detail: c.detail, remediation: c.remediation })),
    exposedEndpoints,
    findings,
    honestScope:
      'Agentless SSRF-safe HTTP/TLS & exposed-endpoint runtime probe. Does NOT deploy kernel eBPF agents or crawl live AWS/GCP/Azure IAM accounts.',
  };
}
