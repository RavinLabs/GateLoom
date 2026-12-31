import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { collectConfigFiles } from '../../src/cli/commands/collect.js';
import {
  INSECURE_COMPOSE,
  INSECURE_DOCKERFILE,
  INSECURE_GITLAB_CI,
  INSECURE_K8S,
  INSECURE_NGINX_CONF,
  INSECURE_PACKAGE_JSON,
  INSECURE_SERVERLESS,
  INSECURE_TERRAFORM,
  INSECURE_TSCONFIG,
  INSECURE_WORKFLOW,
} from '../fixtures/configs.js';

function writeRel(root: string, rel: string, content: string): void {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
}

test('collectConfigFiles discovers all 8 universal categories and skips node_modules/.git', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-collect-'));
  try {
    writeRel(dir, '.github/workflows/ci.yml', INSECURE_WORKFLOW);
    writeRel(dir, '.gitlab-ci.yml', INSECURE_GITLAB_CI);
    writeRel(dir, 'Dockerfile', INSECURE_DOCKERFILE);
    writeRel(dir, 'docker-compose.yml', INSECURE_COMPOSE);
    writeRel(dir, 'k8s/deploy.yml', INSECURE_K8S);
    writeRel(dir, 'terraform/main.tf', INSECURE_TERRAFORM);
    writeRel(dir, 'vercel.json', INSECURE_SERVERLESS);
    writeRel(dir, 'package.json', INSECURE_PACKAGE_JSON);
    writeRel(dir, 'nginx.conf', INSECURE_NGINX_CONF);
    writeRel(dir, 'tsconfig.json', INSECURE_TSCONFIG);
    writeRel(dir, 'node_modules/pkg/package.json', '{}');
    writeRel(dir, '.git/config', '[core]');

    const files = await collectConfigFiles(dir);
    const paths = new Set(files.map((f) => f.path));
    assert.ok(paths.has('.github/workflows/ci.yml'));
    assert.ok(paths.has('.gitlab-ci.yml'));
    assert.ok(paths.has('Dockerfile'));
    assert.ok(paths.has('docker-compose.yml'));
    assert.ok(paths.has('k8s/deploy.yml'));
    assert.ok(paths.has('terraform/main.tf'));
    assert.ok(paths.has('vercel.json'));
    assert.ok(paths.has('package.json'));
    assert.ok(paths.has('nginx.conf'));
    assert.ok(paths.has('tsconfig.json'));
    assert.equal(paths.has('node_modules/pkg/package.json'), false);
    assert.equal(paths.has('.git/config'), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('collectConfigFiles caps results at 20 files and supports single-file mode', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-collect-cap-'));
  try {
    for (let i = 0; i < 25; i += 1) {
      writeRel(dir, `terraform/mod-${String(i).padStart(2, '0')}.tf`, 'resource "null_resource" "a" {}\n');
    }
    const capped = await collectConfigFiles(dir);
    assert.equal(capped.length, 20);

    const single = await collectConfigFiles(path.join(dir, 'terraform/mod-00.tf'));
    assert.equal(single.length, 1);
    assert.equal(single[0].path, 'mod-00.tf');
    assert.equal(single[0].kind, 'iac');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('collectConfigFiles throws clear errors on missing path and empty directory', async () => {
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-collect-empty-'));
  try {
    await assert.rejects(() => collectConfigFiles(path.join(empty, 'nope')), /Path not found/);
    writeRel(empty, 'README.txt', 'plain text');
    await assert.rejects(() => collectConfigFiles(empty), /No scannable configuration files found/);
  } finally {
    fs.rmSync(empty, { recursive: true, force: true });
  }
});
