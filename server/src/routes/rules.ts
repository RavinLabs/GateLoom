import type { Express } from 'express';
import { runCustomRulesScan } from '../scanner/sast/customRules.js';
import type { ScannedFileInput } from '../types.js';

export const DEFAULT_RULES_TEMPLATE = `version: 1
rules:
  - id: ORG-NO-CONSOLE-LOG
    severity: medium
    pattern: "console\\\\.log\\\\("
    files: "*.ts"
    exclude: "*.test.ts"
    message: "Use structured logger instead of console.log"
    remediation: "Import logger from your logging utility"
`;

/**
 * Registers custom `.gateloom/rules.yml` live test endpoint used by the Web UI Rule Editor.
 */
export function registerRulesRoutes(app: Express): void {
  app.post('/api/rules/test', (req, res) => {
    const body = (req.body ?? {}) as {
      rulesYaml?: unknown;
      files?: Array<{ path?: unknown; content?: unknown }>;
    };
    const rulesYaml = typeof body.rulesYaml === 'string' ? body.rulesYaml : '';
    if (!rulesYaml.trim()) {
      res.status(400).json({ error: 'Provide non-empty rulesYaml.' });
      return;
    }
    const rawFiles = Array.isArray(body.files) ? body.files : [];
    const files: ScannedFileInput[] = rawFiles
      .filter((f): f is { path: string; content: string } => typeof f.path === 'string' && typeof f.content === 'string')
      .slice(0, 40)
      .map((f) => ({ path: f.path.trim() || 'sample.ts', content: f.content.slice(0, 80_000) }));

    const report = runCustomRulesScan(files, rulesYaml);
    res.json({ ok: true, ...report });
  });
}
