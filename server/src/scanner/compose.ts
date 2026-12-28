import { LineCounter, isMap, isScalar, isSeq, parseDocument, type Node } from 'yaml';
import type { Finding, ScannedFile } from '../types.js';
import { findMapPair, getLine, mkFindingId, snippetAtLine } from './shared.js';
import type { ScanFileResult } from './index.js';

export function scanCompose(filePath: string, content: string): ScanFileResult {
  const lines = content.split(/\r?\n/);
  const lineCounter = new LineCounter();
  const doc = parseDocument(content, { lineCounter });
  const findings: Finding[] = [];

  if (doc.errors.length > 0) {
    return {
      file: { path: filePath, kind: 'compose', content, syntaxValid: false, syntaxError: doc.errors[0].message },
      findings,
    };
  }

  const root = doc.contents;
  const servicesPair = isMap(root) ? findMapPair(root, 'services') : undefined;
  const isDevOverride = /override|dev|local/i.test(filePath);

  if (servicesPair && isMap(servicesPair.value)) {
    for (const svcPair of servicesPair.value.items) {
      if (!isMap(svcPair.value) || !isScalar(svcPair.key)) continue;
      const svcName = String(svcPair.key.value);

      // DC-001: privileged: true
      const privPair = findMapPair(svcPair.value, 'privileged');
      if (privPair && isScalar(privPair.value) && privPair.value.value === true) {
        const line = getLine(lineCounter, privPair.value);
        findings.push({
          id: mkFindingId('DC-001', filePath, line, svcName),
          ruleId: 'DC-001',
          severity: 'critical',
          filePath,
          line,
          snippet: snippetAtLine(lines, line),
          title: `Service "${svcName}" runs with privileged: true`,
          description: 'Privileged containers bypass host isolation and can access host devices.',
          status: 'open',
          remediationHint:
            'Remove `privileged: true` and grant only minimal Linux capabilities (verify app still runs — removing privileged may break hardware/network tooling).',
          meta: { service: svcName },
        });
      }

      // DC-002: docker.sock mount
      const volsPair = findMapPair(svcPair.value, 'volumes');
      if (volsPair && isSeq(volsPair.value)) {
        for (const item of volsPair.value.items) {
          if (isScalar(item) && String(item.value).includes('/var/run/docker.sock')) {
            const line = getLine(lineCounter, item);
            findings.push({
              id: mkFindingId('DC-002', filePath, line, svcName),
              ruleId: 'DC-002',
              severity: 'critical',
              filePath,
              line,
              snippet: snippetAtLine(lines, line),
              title: `Service "${svcName}" mounts Docker socket`,
              description: 'Mounting `/var/run/docker.sock` grants near-root control over the host Docker daemon.',
              status: 'open',
              remediationHint: 'Avoid mounting docker.sock or use a restricted read-only socket proxy.',
              meta: { service: svcName },
            });
          }
        }
      }

      // DC-004: Port exposure with DETERMINISTIC context rule for localhost-only dev override
      const portsPair = findMapPair(svcPair.value, 'ports');
      if (portsPair && isSeq(portsPair.value)) {
        for (const p of portsPair.value.items) {
          if (!isScalar(p)) continue;
          const val = String(p.value);
          const line = getLine(lineCounter, p);
          const dbPortMatch = val.match(/(5432|3306|6379|27017)/);
          if (dbPortMatch) {
            const isLocalhostOnly = val.startsWith('127.0.0.1:') || val.startsWith('localhost:');
            if (isLocalhostOnly && isDevOverride) {
              // Deterministic context suppression — NEVER decided by LLM
              findings.push({
                id: mkFindingId('DC-004', filePath, line, svcName),
                ruleId: 'DC-004',
                severity: 'low',
                filePath,
                line,
                snippet: snippetAtLine(lines, line),
                title: `DB port bound to localhost in dev override (${val})`,
                description: 'Database port is exposed only on loopback interface inside a dev/override file.',
                status: 'suppressed_context',
                contextNote:
                  'Deterministic context rule CTX-LOCAL-DEV: bound strictly to 127.0.0.1 inside a dev/override compose file.',
                remediationHint: 'Keep loopback-only binding out of production compose files.',
                meta: { service: svcName },
              });
            } else if (!isLocalhostOnly) {
              findings.push({
                id: mkFindingId('DC-004', filePath, line, svcName),
                ruleId: 'DC-004',
                severity: 'high',
                filePath,
                line,
                snippet: snippetAtLine(lines, line),
                title: `Service "${svcName}" exposes DB port publicly (${val})`,
                description: 'Binding a database port to all interfaces (`0.0.0.0`) increases remote attack surface.',
                status: 'open',
                remediationHint: 'Bind explicitly to `127.0.0.1:<host>:<container>` or keep inside an internal Docker network.',
                meta: { service: svcName },
              });
            }
          }
        }
      }
    }
  }

  return {
    file: { path: filePath, kind: 'compose', content, syntaxValid: true },
    findings,
  };
}
