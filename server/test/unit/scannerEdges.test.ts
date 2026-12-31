import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scanDockerfile } from '../../src/scanner/ci-containers/dockerfile.js';
import { scanCompose } from '../../src/scanner/ci-containers/compose.js';
import { scanWorkflow } from '../../src/scanner/ci-containers/workflow.js';

test('scanDockerfile flags DF-004 remote ADD URL and rejects Dockerfile without FROM', () => {
  const remoteAdd = scanDockerfile('Dockerfile', [
    'FROM node:20@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    'ADD https://example.com/tool.tar.gz /tmp/tool.tar.gz',
    'USER node',
    'CMD ["node", "index.js"]',
  ].join('\n'));
  assert.equal(remoteAdd.file.syntaxValid, true);
  assert.ok(remoteAdd.findings.some((f) => f.ruleId === 'DF-004'));

  const missingFrom = scanDockerfile('Dockerfile', 'RUN echo "no base image"\n');
  assert.equal(missingFrom.file.syntaxValid, false);
  assert.match(missingFrom.file.syntaxError ?? '', /missing required FROM/i);
});

test('scanCompose and scanWorkflow report invalid YAML syntax without throwing', () => {
  const badCompose = scanCompose('docker-compose.yml', 'services:\n  api: [unclosed');
  assert.equal(badCompose.file.syntaxValid, false);
  assert.ok(badCompose.file.syntaxError);

  const badWorkflow = scanWorkflow('.github/workflows/ci.yml', 'on: [push\njobs: {');
  assert.equal(badWorkflow.file.syntaxValid, false);
  assert.ok(badWorkflow.file.syntaxError);

  const nonObjectWorkflow = scanWorkflow('.github/workflows/ci.yml', '- just\n- a\n- list\n');
  assert.equal(nonObjectWorkflow.file.syntaxValid, false);
});
