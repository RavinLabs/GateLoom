import type { Finding, ScanRun } from '../../types.js';

function sarifLevel(severity: Finding['severity']): 'error' | 'warning' | 'note' {
  if (severity === 'critical' || severity === 'high') return 'error';
  if (severity === 'medium') return 'warning';
  return 'note';
}

/**
 * Exports a GateLoom ScanRun as a valid SARIF 2.1.0 document suitable for
 * GitHub Security → Code Scanning uploads.
 */
export function buildSarifReport(run: ScanRun): Record<string, unknown> {
  const ruleMap = new Map<string, { id: string; shortDescription: { text: string }; help: { text: string } }>();
  for (const f of run.findings) {
    if (!ruleMap.has(f.ruleId)) {
      ruleMap.set(f.ruleId, {
        id: f.ruleId,
        shortDescription: { text: f.title },
        help: { text: f.remediationHint },
      });
    }
  }
  return {
    $schema: 'https://raw.githubusercontent.com/oasis-tcs/sarif-spec/main/sarif-2.1/schema/sarif-schema-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: 'GateLoom',
            informationUri: 'https://github.com/RavinLabs/GateLoom',
            rules: Array.from(ruleMap.values()),
          },
        },
        results: run.findings.map((f) => ({
          ruleId: f.ruleId,
          level: sarifLevel(f.severity),
          message: { text: `${f.title}: ${f.description}` },
          locations: [
            {
              physicalLocation: {
                artifactLocation: { uri: f.filePath.replace(/\\/g, '/') },
                region: { startLine: Math.max(1, f.line || 1) },
              },
            },
          ],
          properties: {
            status: f.status,
            severity: f.severity,
            remediationHint: f.remediationHint,
          },
        })),
      },
    ],
  };
}
