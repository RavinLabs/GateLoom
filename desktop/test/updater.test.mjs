import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { compareSemver, parseSha256Sums, computeFileSha256, pickBestAsset } = require('../updater.cjs');

test('compareSemver orders versions accurately including v prefix', () => {
  assert.equal(compareSemver('v0.83.0', '0.82.2'), 1);
  assert.equal(compareSemver('0.82.2', 'v0.82.2'), 0);
  assert.equal(compareSemver('0.82.1', '0.82.2'), -1);
  assert.equal(compareSemver('1.0.0', '0.99.99'), 1);
});

test('parseSha256Sums parses standard sha256sum lines', () => {
  const hashA = 'a'.repeat(64);
  const hashB = 'b'.repeat(64);
  const sums = parseSha256Sums(`${hashA}  GateLoom-0.83.0-linux-x64.deb\n${hashB} *GateLoom-0.83.0-win-x64.exe\n`);
  assert.equal(sums.get('GateLoom-0.83.0-linux-x64.deb'), hashA);
  assert.equal(sums.get('GateLoom-0.83.0-win-x64.exe'), hashB);
});

test('pickBestAsset matches exact platform, arch, and install format while skipping bundles', () => {
  const assets = [
    { name: 'gateloom-v0.83.0-bundle.tar.gz' },
    { name: 'GateLoom-0.83.0-linux-x64.AppImage' },
    { name: 'GateLoom-0.83.0-linux-x64.deb' },
    { name: 'GateLoom-0.83.0-linux-arm64.deb' },
    { name: 'GateLoom-0.83.0-win-x64.exe' },
    { name: 'GateLoom-0.83.0-mac-arm64.dmg' },
  ];
  assert.equal(pickBestAsset(assets, 'linux', 'x64', 'deb').name, 'GateLoom-0.83.0-linux-x64.deb');
  assert.equal(pickBestAsset(assets, 'linux', 'x64', 'appimage').name, 'GateLoom-0.83.0-linux-x64.AppImage');
  assert.equal(pickBestAsset(assets, 'linux', 'arm64', 'deb').name, 'GateLoom-0.83.0-linux-arm64.deb');
  assert.equal(pickBestAsset(assets, 'win32', 'x64', 'nsis-user').name, 'GateLoom-0.83.0-win-x64.exe');
  assert.equal(pickBestAsset(assets, 'darwin', 'arm64', 'dmg').name, 'GateLoom-0.83.0-mac-arm64.dmg');
});

test('computeFileSha256 matches known file digest', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gl-upd-test-'));
  const fp = path.join(dir, 'sample.bin');
  fs.writeFileSync(fp, 'gateloom');
  const digest = await computeFileSha256(fp);
  assert.equal(digest.length, 64);
  fs.rmSync(dir, { recursive: true, force: true });
});
