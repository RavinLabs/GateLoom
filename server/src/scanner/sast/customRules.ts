import { parse as parseYaml } from 'yaml';
import type { Finding, ScannedFileInput } from '../../types.js';

export interface CustomRuleSpec {
  id: string;
  severity: Finding['severity'];
  pattern?: string;
  contains?: string;
  files?: string | string[];
  exclude?: string | string[];
  message: string;
  remediation?: string;
  enabled?: boolean;
}

export interface CustomRulesReport {
  configFile: string | null;
  rulesLoaded: number;
  filesEvaluated: number;
  warnings: string[];
  findings: Finding[];
}

const VALID_SEVERITIES = new Set<Finding['severity']>(['critical', 'high', 'medium', 'low']);
const MAX_PATTERN_LEN = 240;
const COMMENT_LINE_RE = /^\s*(?:\/\/|#|\*|\/\*)/;

/** Convert a simple glob (*, **, ?) into a safe anchored RegExp. */
export function globToRegex(glob: string): RegExp {
  const escaped = glob
    .trim()
    .replace(/\\/g, '/')
    .replace(/[.+^${}()|[\]]/g, '\\$&')
    .replace(/\*\*/g, '__GLOBSTAR__')
    .replace(/\*/g, '[^/]*')
    .replace(/\?/g, '[^/]')
    .replace(/__GLOBSTAR__/g, '.*');
  return new RegExp(`(?:^|/)${escaped}$`, 'i');
}

function matchesAnyGlob(filePath: string, globs?: string | string[]): boolean {
  if (!globs) return true;
  const list = Array.isArray(globs) ? globs : [globs];
  if (list.length === 0) return true;
  const norm = filePath.replace(/\\/g, '/');
  return list.some((g) => globToRegex(g).test(norm));
}

function isExcluded(filePath: string, globs?: string | string[]): boolean {
  if (!globs) return false;
  const list = Array.isArray(globs) ? globs : [globs];
  const norm = filePath.replace(/\\/g, '/');
  return list.some((g) => globToRegex(g).test(norm));
}

/**
 * Parse and validate `.gateloom/rules.yml` content safely (no eval, bounded regex length).
 */
export function parseCustomRulesYaml(yamlContent: string): { rules: CustomRuleSpec[]; warnings: string[] } {
  const warnings: string[] = [];
  const rules: CustomRuleSpec[] = [];
  let doc: unknown;
  try {
    doc = parseYaml(yamlContent);
  } catch (err) {
    return { rules: [], warnings: [`Invalid YAML in .gateloom/rules.yml: ${err instanceof Error ? err.message : String(err)}`] };
  }

  const root = (doc ?? {}) as { rules?: unknown };
  if (!Array.isArray(root.rules)) {
    return { rules: [], warnings: ['Expected top-level `rules:` array in .gateloom/rules.yml.'] };
  }

  for (let i = 0; i < root.rules.length; i++) {
    const raw = (root.rules[i] ?? {}) as Record<string, unknown>;
    const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().toUpperCase() : '';
    const message = typeof raw.message === 'string' && raw.message.trim() ? raw.message.trim() : '';
    const sevRaw = typeof raw.severity === 'string' ? raw.severity.toLowerCase() : 'medium';
    const severity: Finding['severity'] = VALID_SEVERITIES.has(sevRaw as Finding['severity'])
      ? (sevRaw as Finding['severity'])
      : 'medium';
    const enabled = raw.enabled !== false;

    if (!id || !message) {
      warnings.push(`Rule #${i + 1} skipped: requires non-empty "id" and "message".`);
      continue;
    }
    const pattern = typeof raw.pattern === 'string' && raw.pattern.length > 0 ? raw.pattern : undefined;
    const contains = typeof raw.contains === 'string' && raw.contains.length > 0 ? raw.contains : undefined;
    if (!pattern && !contains) {
      warnings.push(`Rule "${id}" skipped: provide "pattern" (regex) or "contains" (literal).`);
      continue;
    }
    if (pattern && pattern.length > MAX_PATTERN_LEN) {
      warnings.push(`Rule "${id}" skipped: pattern exceeds ${MAX_PATTERN_LEN} chars.`);
      continue;
    }
    if (pattern) {
      try {
        new RegExp(pattern);
      } catch {
        warnings.push(`Rule "${id}" skipped: invalid regex pattern.`);
        continue;
      }
    }

    rules.push({
      id,
      severity,
      pattern,
      contains,
      files: raw.files as string | string[] | undefined,
      exclude: raw.exclude as string | string[] | undefined,
      message,
      remediation: typeof raw.remediation === 'string' ? raw.remediation.trim() : undefined,
      enabled,
    });
  }

  return { rules, warnings };
}

/**
 * Evaluate custom `.gateloom/rules.yml` rules against a set of repository files.
 * Never crashes on malformed YAML or invalid regexes — emits warnings honestly instead.
 */
export function runCustomRulesScan(files: ScannedFileInput[], explicitRulesYaml?: string): CustomRulesReport {
  const rulesFile = files.find((f) => /(^|\/)\.gateloom\/rules\.ya?ml$/i.test(f.path.replace(/\\/g, '/')));
  const yamlText = explicitRulesYaml ?? rulesFile?.content;
  if (!yamlText) {
    return {
      configFile: null,
      rulesLoaded: 0,
      filesEvaluated: 0,
      warnings: ['No .gateloom/rules.yml found.'],
      findings: [],
    };
  }

  const { rules, warnings } = parseCustomRulesYaml(yamlText);
  const activeRules = rules.filter((r) => r.enabled !== false);
  const compiled = activeRules.map((rule) => ({
    rule,
    regex: rule.pattern ? new RegExp(rule.pattern) : null,
  }));

  const findings: Finding[] = [];
  let filesEvaluated = 0;

  for (const file of files) {
    const norm = file.path.replace(/\\/g, '/');
    if (/(^|\/)\.gateloom\/rules\.ya?ml$/i.test(norm)) continue;
    const applicable = compiled.filter(
      ({ rule }) => matchesAnyGlob(norm, rule.files) && !isExcluded(norm, rule.exclude),
    );
    if (applicable.length === 0) continue;
    filesEvaluated += 1;

    const lines = file.content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (COMMENT_LINE_RE.test(line)) continue;
      for (const { rule, regex } of applicable) {
        const hit = regex ? regex.test(line) : rule.contains ? line.includes(rule.contains) : false;
        if (!hit) continue;
        findings.push({
          id: `custom-${rule.id.toLowerCase()}-${norm}-${i + 1}`,
          ruleId: rule.id,
          severity: rule.severity,
          filePath: norm,
          line: i + 1,
          snippet: line.trim().slice(0, 140),
          title: rule.message,
          description: `Matched org policy rule "${rule.id}" from .gateloom/rules.yml.`,
          remediationHint: rule.remediation || `Update ${norm}:${i + 1} to satisfy org rule ${rule.id}.`,
          status: 'open',
        });
      }
    }
  }

  return {
    configFile: explicitRulesYaml ? 'inline' : rulesFile?.path ?? null,
    rulesLoaded: activeRules.length,
    filesEvaluated,
    warnings,
    findings,
  };
}
