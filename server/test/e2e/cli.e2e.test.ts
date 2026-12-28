import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { INSECURE_DOCKERFILE, INSECURE_WORKFLOW } from '../fixtures/configs.js';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const cliJs = path.join(serverDir, 'dist/src/cli/index.js');

test('E2E CLI: scan a temp workspace dir (--json), history contains it, exit code reflects findings', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-e2e-cli-'));
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-e2e-home-'));
  try {
    fs.mkdirSync(path.join(dir, '.github', 'workflows'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'Dockerfile'), INSECURE_DOCKERFILE, 'utf8');
    fs.writeFileSync(path.join(dir, '.github/workflows/ci.yml'), INSECURE_WORKFLOW, 'utf8');

    const env = { ...process.env, HOME: home };
    const scan = spawnSync(process.execPath, [cliJs, 'scan', dir, '--json'], { cwd: home, env, encoding: 'utf8' });
    // The patcher verifiably fixes the high-severity DF-001 (root user), so no
    // high findings remain open and the documented exit code is 0.
    assert.equal(scan.status, 0, `expected exit 0, stdout=${scan.stdout} stderr=${scan.stderr}`);
    const run = JSON.parse(scan.stdout) as {
      id: string;
      sessionId?: string;
      summary: { totalFiles: number; totalFindings: number; fixedVerified: number };
      agents: unknown[];
    };
    assert.equal(run.summary.totalFiles, 2);
    assert.ok(run.summary.totalFindings > 0);
    assert.ok(run.summary.fixedVerified > 0, 'verified patches should be applied for fixable findings');
    assert.ok(run.agents.length > 0);
    assert.match(run.sessionId ?? '', /^cli-/);

    const history = spawnSync(process.execPath, [cliJs, 'history', '--json'], { cwd: home, env, encoding: 'utf8' });
    assert.equal(history.status, 0);
    const items = JSON.parse(history.stdout) as Array<{ id: string }>;
    assert.ok(items.some((i) => i.id === run.id));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(home, { recursive: true, force: true });
  }
});
