import assert from 'node:assert/strict';
import test from 'node:test';
import {
  collectPackagesFromInputs,
  extractCargoLockPackages,
  extractGoSumPackages,
  extractNpmPackagesFromLockfile,
  extractPnpmPackages,
  extractPythonRequirements,
  extractYarnPackages,
} from '../../src/scanner/supply-chain/osvAudit.js';

test('extractNpmPackagesFromLockfile parses lockfileVersion 3 packages', () => {
  const lock = JSON.stringify({
    lockfileVersion: 3,
    packages: {
      '': { name: 'demo' },
      'node_modules/zod': { version: '3.25.76' },
      'node_modules/@scope/pkg': { version: '1.2.3' },
    },
  });
  const pkgs = extractNpmPackagesFromLockfile(lock);
  assert.equal(pkgs.length, 2);
  assert.equal(pkgs[0].name, 'zod');
  assert.equal(pkgs[0].version, '3.25.76');
  assert.equal(pkgs[1].name, '@scope/pkg');
  assert.equal(pkgs[1].ecosystem, 'npm');
});

test('extractPnpmPackages parses pnpm lockfile entries', () => {
  const yaml = `packages:\n  zod@3.25.76:\n    resolution: {}\n  /@types/node@22.0.0:\n    resolution: {}\n`;
  const pkgs = extractPnpmPackages(yaml);
  assert.equal(pkgs.length, 2);
  assert.equal(pkgs[0].name, 'zod');
  assert.equal(pkgs[1].name, '@types/node');
});

test('extractYarnPackages parses yarn.lock blocks', () => {
  const yarn = `lodash@^4.17.0:\n  version "4.17.21"\n  resolved "https://registry.yarnpkg.com/..."\n`;
  const pkgs = extractYarnPackages(yarn);
  assert.equal(pkgs.length, 1);
  assert.equal(pkgs[0].name, 'lodash');
  assert.equal(pkgs[0].version, '4.17.21');
});

test('extractPythonRequirements parses pinned requirements', () => {
  const req = `# comment\nrequests==2.31.0 # http\nflask==3.0.0\nloose>=1.0\n`;
  const pkgs = extractPythonRequirements(req);
  assert.equal(pkgs.length, 2);
  assert.equal(pkgs[0].ecosystem, 'PyPI');
  assert.equal(pkgs[1].name, 'flask');
});

test('extractGoSumPackages deduplicates go.mod and module entries', () => {
  const goSum = `golang.org/x/net v0.20.0 h1:abc=\ngolang.org/x/net v0.20.0/go.mod h1:def=\n`;
  const pkgs = extractGoSumPackages(goSum);
  assert.equal(pkgs.length, 1);
  assert.equal(pkgs[0].ecosystem, 'Go');
  assert.equal(pkgs[0].version, 'v0.20.0');
});

test('extractCargoLockPackages parses Cargo.lock packages', () => {
  const cargo = `[[package]]\nname = "serde"\nversion = "1.0.200"\n`;
  const pkgs = extractCargoLockPackages(cargo);
  assert.equal(pkgs.length, 1);
  assert.equal(pkgs[0].ecosystem, 'crates.io');
  assert.equal(pkgs[0].name, 'serde');
});

test('collectPackagesFromInputs aggregates multiple ecosystems', () => {
  const all = collectPackagesFromInputs([
    { path: 'requirements.txt', content: 'requests==2.31.0\n' },
    { path: 'Cargo.lock', content: '[[package]]\nname = "tokio"\nversion = "1.38.0"\n' },
  ]);
  assert.equal(all.length, 2);
});
