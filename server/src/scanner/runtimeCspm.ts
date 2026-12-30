import { scanUrlSecurityHeaders, validatePublicHttpUrl } from '../browserScanner.js';
import type { Finding } from '../types.js';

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
        // Avoid false positives when SPAs serve index.html (200 text/html) for unknown paths
        const looksLikeSpaFallback =
          ct.includes('text/html') && (probe.path === '/.env' || probe.path === '/.git/HEAD' || probe.path === '/swagger.json' || probe.path === '/actuator/env');
        const exposed = res.status === 200 && !looksLikeSpaFallback;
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
