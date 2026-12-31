import assert from 'node:assert/strict';
import test from 'node:test';
import { runAstSastScan } from '../../src/scanner/sast/astSast.js';

test('runAstSastScan traces tainted req.query through variables into SQL, command, fs, and SSRF sinks', () => {
  const code = `
    export async function handler(req, res) {
      const userId = req.query.id;
      const sql = \`SELECT * FROM users WHERE id = \${userId}\`;
      db.query(sql);
      const cmd = "ls " + req.body.dir;
      execSync(cmd);
      const target = req.params.file;
      fs.readFileSync(target);
      const url = req.query.url;
      await fetch(url);
    }
  `;
  const findings = runAstSastScan([{ path: 'src/api/demo/route.ts', content: code }]);
  const rules = new Set(findings.map((f) => f.ruleId));
  assert.ok(rules.has('AST-SQLI'));
  assert.ok(rules.has('AST-CMDI'));
  assert.ok(rules.has('AST-PATH-TRAVERSAL'));
  assert.ok(rules.has('AST-SSRF'));
});

test('runAstSastScan ignores comments and string prose (zero false positives)', () => {
  const code = `
    // Never call eval(userInput) or db.query(sql)
    export const doc = "Avoid new Function(x) and rejectUnauthorized: false";
    export const safe = () => db.prepare("SELECT * FROM users WHERE id = ?").get(1);
  `;
  const findings = runAstSastScan([{ path: 'src/safe.ts', content: code }]);
  assert.equal(findings.length, 0);
});

test('runAstSastScan catches real eval() and new Function() AST nodes', () => {
  const code = `
    export const a = (s) => eval(s);
    export const b = (s) => new Function(s);
  `;
  const findings = runAstSastScan([{ path: 'src/dyn.js', content: code }]);
  assert.equal(findings.filter((f) => f.ruleId === 'AST-EVAL').length, 2);
});
