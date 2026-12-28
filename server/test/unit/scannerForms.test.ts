import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scanFile } from '../../src/scanner/index.js';

test('workflow trigger forms: scalar and sequence pull_request_target with head checkout', () => {
  const scalar = `name: x
permissions: read-all
on: pull_request_target
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@0123456789abcdef0123456789abcdef01234567
        with:
          ref: \${{ github.event.pull_request.head.sha }}
`;
  assert.ok(scanFile('.github/workflows/a.yml', scalar).findings.some((f) => f.ruleId === 'GH-003'));

  const seq = scalar.replace('on: pull_request_target', 'on: [pull_request_target]');
  assert.ok(scanFile('.github/workflows/a.yml', seq).findings.some((f) => f.ruleId === 'GH-003'));
});

test('pull_request_target without head checkout is not GH-003', () => {
  const body = `name: x
permissions: read-all
on: pull_request_target
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@0123456789abcdef0123456789abcdef01234567
`;
  assert.equal(scanFile('.github/workflows/a.yml', body).findings.some((f) => f.ruleId === 'GH-003'), false);
});

test('dockerfile ENV space-form secret and bare ARG secret are both flagged DF-003', () => {
  const body = `FROM node:22-alpine
ARG API_KEY
ENV MY_SECRET somevalue
USER node
CMD ["node","i.js"]
`;
  const ids = scanFile('Dockerfile', body).findings.filter((f) => f.ruleId === 'DF-003');
  assert.equal(ids.length, 2);
  assert.ok(ids.some((f) => f.meta?.instruction === 'ENV'));
  assert.ok(ids.some((f) => f.meta?.instruction === 'ARG'));
});

test('dockerfile multi-stage: later stage non-root USER clears DF-001, root final stage flags it', () => {
  const ok = `FROM node:22 AS build
RUN npm ci
FROM node:22-alpine
USER node
CMD ["node","i.js"]
`;
  assert.equal(scanFile('Dockerfile', ok).findings.some((f) => f.ruleId === 'DF-001'), false);

  const bad = `FROM node:22 AS build
USER node
FROM node:22-alpine
CMD ["node","i.js"]
`;
  assert.ok(scanFile('Dockerfile', bad).findings.some((f) => f.ruleId === 'DF-001'));
});
