import assert from 'node:assert/strict';
import test from 'node:test';
import { runPolyglotSastScan } from '../../src/scanner/sast/polyglotSast.js';

test('runPolyglotSastScan detects Python, Go, Java, Rust, and C/C++ risks while skipping comments', () => {
  const report = runPolyglotSastScan([
    { path: 'app.py', content: '# eval(x)\ndata = pickle.loads(raw)\nrequests.get(u, verify=False)\n' },
    { path: 'main.go', content: 'cfg := &tls.Config{InsecureSkipVerify: true}\n' },
    { path: 'Main.java', content: 'ObjectInputStream ois = new ObjectInputStream(in);\n' },
    { path: 'lib.rs', content: 'let c = Client::builder().danger_accept_invalid_certs(true).build();\n' },
    { path: 'buf.c', content: 'strcpy(dst, src);\n' },
  ]);

  assert.equal(report.filesScanned, 5);
  assert.deepEqual(Object.keys(report.languagesScanned).sort(), ['c/c++', 'go', 'java', 'python', 'rust']);
  const ids = report.findings.map((f) => f.ruleId);
  assert.ok(ids.includes('POLY-PY-DESERIALIZE'));
  assert.ok(ids.includes('POLY-PY-TLS'));
  assert.ok(!ids.includes('POLY-PY-EVAL')); // skipped commented line!
  assert.ok(ids.includes('POLY-GO-TLS'));
  assert.ok(ids.includes('POLY-JAVA-DESERIALIZE'));
  assert.ok(ids.includes('POLY-RS-TLS'));
  assert.ok(ids.includes('POLY-C-UNSAFE-FUNC'));
});
