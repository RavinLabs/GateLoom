import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyFileKind, categoryForKind, isScannableConfigPath } from '../../src/scanner/categories.js';
import { scanUniversalFile } from '../../src/scanner/universal.js';
import { isPrivateOrBlockedHost, validatePublicHttpUrl } from '../../src/browserScanner.js';

test('universal classifier recognizes all 8 categories accurately', () => {
  assert.equal(classifyFileKind('.github/workflows/ci.yml'), 'workflow');
  assert.equal(classifyFileKind('.gitlab-ci.yml'), 'ci_config');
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
  assert.equal(categoryForKind('iac'), 'iac');
  assert.equal(categoryForKind('ci_config'), 'ci_cd');
});

test('universal scanner flags real Kubernetes, IaC, and Supply Chain issues', () => {
  const k8s = scanUniversalFile('k8s/deploy.yml', 'privileged: true\nhostNetwork: true\nrunAsUser: 0\n', 'kubernetes');
  assert.equal(k8s.findings.length, 3);
  assert.deepEqual(k8s.findings.map((f) => f.ruleId), ['K8S-001', 'K8S-002', 'K8S-003']);

  const tf = scanUniversalFile('terraform/sg.tf', 'cidr_blocks = ["0.0.0.0/0"]\nacl = "public-read"\n', 'iac');
  assert.equal(tf.findings.length, 2);
  assert.equal(tf.findings[1].severity, 'critical');

  const pkg = scanUniversalFile('package.json', '{"dependencies":{"foo":"*"}}', 'supply_chain');
  assert.equal(pkg.file.syntaxValid, true);
  assert.equal(pkg.findings[0].ruleId, 'PKG-001');
});

test('browserScanner SSRF guard blocks loopback, private, and link-local hosts', () => {
  assert.equal(isPrivateOrBlockedHost('localhost'), true);
  assert.equal(isPrivateOrBlockedHost('127.0.0.1'), true);
  assert.equal(isPrivateOrBlockedHost('10.0.0.5'), true);
  assert.equal(isPrivateOrBlockedHost('192.168.1.10'), true);
  assert.equal(isPrivateOrBlockedHost('169.254.169.254'), true);
  assert.equal(isPrivateOrBlockedHost('::1'), true);
  assert.equal(isPrivateOrBlockedHost('gateloom.averqel.com'), false);
  assert.throws(() => validatePublicHttpUrl('http://127.0.0.1:8787'));
  assert.throws(() => validatePublicHttpUrl('file:///etc/passwd'));
  assert.equal(validatePublicHttpUrl('gateloom.averqel.com').protocol, 'https:');
});
