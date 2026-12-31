import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyFileKind, categoryForKind, isScannableConfigPath } from '../../src/scanner/categories.js';
import { scanUniversalFile } from '../../src/scanner/universal.js';
import { isPrivateOrBlockedHost, validatePublicHttpUrl } from '../../src/browser/browserScanner.js';
import {
  INSECURE_GITLAB_CI,
  INSECURE_K8S,
  INSECURE_NGINX_CONF,
  INSECURE_PACKAGE_JSON,
  INSECURE_SERVERLESS,
  INSECURE_TERRAFORM,
  INSECURE_TSCONFIG,
} from '../fixtures/configs.js';

test('universal classifier recognizes all 8 categories accurately', () => {
  assert.equal(classifyFileKind('.github/workflows/ci.yml'), 'workflow');
  assert.equal(classifyFileKind('.gitlab-ci.yml'), 'ci_config');
  assert.equal(classifyFileKind('Jenkinsfile'), 'ci_config');
  assert.equal(classifyFileKind('Dockerfile'), 'dockerfile');
  assert.equal(classifyFileKind('docker-compose.prod.yml'), 'compose');
  assert.equal(classifyFileKind('k8s/deployment.yaml'), 'kubernetes');
  assert.equal(classifyFileKind('terraform/main.tf'), 'iac');
  assert.equal(classifyFileKind('vercel.json'), 'serverless');
  assert.equal(classifyFileKind('package.json'), 'supply_chain');
  assert.equal(classifyFileKind('nginx.conf'), 'secrets_headers');
  assert.equal(classifyFileKind('tsconfig.json'), 'governance');
  assert.equal(classifyFileKind('src/index.ts'), null);
  assert.equal(isScannableConfigPath('terraform/main.tf'), true);
  assert.equal(isScannableConfigPath('src/index.ts'), false);
  assert.equal(categoryForKind('iac'), 'iac');
  assert.equal(categoryForKind('ci_config'), 'ci_cd');
  assert.equal(categoryForKind('governance'), 'governance');
});

test('universal scanner covers K8S, IaC, Serverless, Supply Chain, Secrets, Governance, and multi-CI rules', () => {
  const k8s = scanUniversalFile('k8s/deploy.yml', INSECURE_K8S, 'kubernetes');
  assert.deepEqual(
    k8s.findings.map((f) => f.ruleId).sort(),
    ['K8S-001', 'K8S-002', 'K8S-003', 'K8S-004'],
  );

  const tf = scanUniversalFile('terraform/sg.tf', INSECURE_TERRAFORM, 'iac');
  assert.deepEqual(
    tf.findings.map((f) => f.ruleId).sort(),
    ['IAC-001', 'IAC-002', 'IAC-003'],
  );
  assert.equal(tf.findings.find((f) => f.ruleId === 'IAC-002')?.severity, 'critical');

  const srv = scanUniversalFile('vercel.json', INSECURE_SERVERLESS, 'serverless');
  assert.equal(srv.file.syntaxValid, true);
  assert.deepEqual(
    srv.findings.map((f) => f.ruleId).sort(),
    ['SRV-001', 'SRV-002'],
  );

  const pkg = scanUniversalFile('package.json', INSECURE_PACKAGE_JSON, 'supply_chain');
  assert.equal(pkg.file.syntaxValid, true);
  assert.deepEqual(
    pkg.findings.map((f) => f.ruleId).sort(),
    ['PKG-001', 'PKG-002', 'PKG-003'],
  );

  const nginx = scanUniversalFile('nginx.conf', INSECURE_NGINX_CONF, 'secrets_headers');
  assert.deepEqual(nginx.findings.map((f) => f.ruleId), ['SEC-002']);

  const sec = scanUniversalFile('.env.example', 'API_KEY=sk-1234567890abcdefghijklmnop\n', 'secrets_headers');
  assert.equal(sec.findings[0].ruleId, 'SEC-001');
  assert.equal(sec.findings[0].severity, 'critical');

  const gov = scanUniversalFile('tsconfig.json', INSECURE_TSCONFIG, 'governance');
  assert.equal(gov.file.syntaxValid, true);
  assert.deepEqual(
    gov.findings.map((f) => f.ruleId).sort(),
    ['GOV-001', 'GOV-002'],
  );

  const ci = scanUniversalFile('.gitlab-ci.yml', INSECURE_GITLAB_CI, 'ci_config');
  assert.deepEqual(ci.findings.map((f) => f.ruleId), ['CI-001']);

  // Invalid JSON is flagged without throwing
  const badJson = scanUniversalFile('package.json', '{broken', 'supply_chain');
  assert.equal(badJson.file.syntaxValid, false);
  assert.ok(badJson.file.syntaxError);

  // Clean config yields zero findings
  const clean = scanUniversalFile('tsconfig.json', '{"compilerOptions":{"strict":true}}', 'governance');
  assert.equal(clean.file.syntaxValid, true);
  assert.equal(clean.findings.length, 0);
});

test('browserScanner SSRF guard blocks loopback, private, link-local, and non-HTTP schemes', () => {
  for (const host of ['localhost', '127.0.0.1', '0.0.0.0', '10.0.0.5', '172.16.0.1', '192.168.1.10', '169.254.169.254', '::1', 'service.local']) {
    assert.equal(isPrivateOrBlockedHost(host), true, `${host} should be blocked`);
  }
  assert.equal(isPrivateOrBlockedHost('gateloom.averqel.com'), false);
  assert.throws(() => validatePublicHttpUrl('http://127.0.0.1:8787'));
  assert.throws(() => validatePublicHttpUrl('http://169.254.169.254/latest/meta-data/'));
  assert.throws(() => validatePublicHttpUrl('file:///etc/passwd'));
  assert.throws(() => validatePublicHttpUrl('ftp://example.com'));
  assert.equal(validatePublicHttpUrl('gateloom.averqel.com').protocol, 'https:');
  assert.equal(validatePublicHttpUrl('https://github.com/RavinLabs/GateLoom').hostname, 'github.com');
});
