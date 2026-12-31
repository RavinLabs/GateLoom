import assert from 'node:assert/strict';
import test from 'node:test';
import { globToRegex, parseCustomRulesYaml, runCustomRulesScan } from '../../src/scanner/sast/customRules.js';

test('globToRegex matches wildcards and nested paths cleanly', () => {
  assert.ok(globToRegex('*.ts').test('src/app.ts'));
  assert.ok(!globToRegex('*.ts').test('src/app.js'));
  assert.ok(globToRegex('src/**/*.ts').test('src/a/b/c.ts'));
});

test('parseCustomRulesYaml parses valid rules and warns safely on bad regex', () => {
  const yaml = `
version: 1
rules:
  - id: ORG-NO-LOG
    severity: medium
    pattern: "console\\\\.log\\\\("
    files: "*.ts"
    message: "No console.log allowed"
  - id: ORG-BAD-REGEX
    severity: high
    pattern: "[unclosed"
    message: "Broken"
`;
  const { rules, warnings } = parseCustomRulesYaml(yaml);
  assert.equal(rules.length, 1);
  assert.equal(rules[0].id, 'ORG-NO-LOG');
  assert.equal(warnings.length, 1);
});

test('runCustomRulesScan applies rules from .gateloom/rules.yml, respects excludes and skips comments', () => {
  const report = runCustomRulesScan([
    {
      path: '.gateloom/rules.yml',
      content: `
rules:
  - id: ORG-NO-TODO
    severity: low
    contains: "FIXME_SECRET"
    files: "*.ts"
    exclude: "*.test.ts"
    message: "Remove temporary secret marker"
`,
    },
    { path: 'src/app.ts', content: '// FIXME_SECRET\nconst k = "FIXME_SECRET";\n' },
    { path: 'src/app.test.ts', content: 'const k = "FIXME_SECRET";\n' },
  ]);

  assert.equal(report.rulesLoaded, 1);
  assert.equal(report.findings.length, 1);
  assert.equal(report.findings[0].filePath, 'src/app.ts');
  assert.equal(report.findings[0].line, 2);
});
