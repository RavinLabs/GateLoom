import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCrossFileChains } from '../../src/graph/chains.js';
import { scanUniversalFile } from '../../src/scanner/universal.js';
import {
  INSECURE_GITLAB_CI,
  INSECURE_K8S,
  INSECURE_NGINX_CONF,
  INSECURE_PACKAGE_JSON,
  INSECURE_SERVERLESS,
  INSECURE_TERRAFORM,
} from '../fixtures/configs.js';

test('buildCrossFileChains correlates CF-004, CF-005, CF-006, CF-007, and CF-008 across all 8 categories', () => {
  const sTf = scanUniversalFile('terraform/main.tf', INSECURE_TERRAFORM, 'iac');
  const sK8s = scanUniversalFile('k8s/deploy.yml', INSECURE_K8S, 'kubernetes');
  const sSrv = scanUniversalFile('vercel.json', INSECURE_SERVERLESS, 'serverless');
  const sSec = scanUniversalFile('.env.example', 'KEY=sk-1234567890abcdefghijklmnop\n', 'secrets_headers');
  const sCi = scanUniversalFile('.gitlab-ci.yml', INSECURE_GITLAB_CI, 'ci_config');
  const sPkg = scanUniversalFile('package.json', INSECURE_PACKAGE_JSON, 'supply_chain');
  const sNginx = scanUniversalFile('nginx.conf', INSECURE_NGINX_CONF, 'secrets_headers');

  const files = [
    sTf.file,
    sK8s.file,
    sSrv.file,
    sSec.file,
    sCi.file,
    sPkg.file,
    sNginx.file,
    { path: 'Dockerfile', kind: 'dockerfile' as const, content: 'FROM node\n', syntaxValid: true },
  ];
  const findings = [
    ...sTf.findings,
    ...sK8s.findings,
    ...sSrv.findings,
    ...sSec.findings,
    ...sCi.findings,
    ...sPkg.findings,
    ...sNginx.findings,
    {
      id: 'df-1',
      ruleId: 'DF-001',
      severity: 'high' as const,
      filePath: 'Dockerfile',
      line: 1,
      snippet: 'FROM node',
      title: 'Container runs as root',
      description: 'No USER set',
      status: 'open' as const,
      remediationHint: 'Add USER node',
    },
  ];

  const chains = buildCrossFileChains(files, findings);
  const chainIds = new Set(chains.map((c) => c.chainId));
  assert.ok(chainIds.has('CF-004'), 'expected CF-004 IaC -> K8s -> Dockerfile chain');
  assert.ok(chainIds.has('CF-005'), 'expected CF-005 Serverless CORS -> Secret chain');
  assert.ok(chainIds.has('CF-006'), 'expected CF-006 CI shell -> Package risk chain');
  assert.ok(chainIds.has('CF-007'), 'expected CF-007 K8s :latest -> weak Dockerfile chain');
  assert.ok(chainIds.has('CF-008'), 'expected CF-008 TLS off -> HTTP endpoint chain');
});
