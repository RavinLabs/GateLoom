import assert from 'node:assert/strict';
import test from 'node:test';
import { compareSemver, parseSha256Sums, pickCliReleaseAsset, renderProgressBar } from '../../src/cli/commands/update.js';

test('cli update compares semver accurately', () => {
  assert.equal(compareSemver('v1.2.0', '1.1.9'), 1);
  assert.equal(compareSemver('0.82.2', 'v0.82.2'), 0);
  assert.equal(compareSemver('0.81.0', '0.82.0'), -1);
});

test('cli update parses checksums and selects platform binary', () => {
  const h = 'c'.repeat(64);
  assert.equal(parseSha256Sums(`${h}  GateLoom-0.83.0-linux-x64.deb`).get('GateLoom-0.83.0-linux-x64.deb'), h);
  const picked = pickCliReleaseAsset(
    [
      { name: 'gateloom-v0.83.0-src.tar.gz', browser_download_url: 'https://x/src', size: 1 },
      { name: 'GateLoom-0.83.0-linux-x64.deb', browser_download_url: 'https://x/deb', size: 2 },
      { name: 'GateLoom-0.83.0-win-x64.exe', browser_download_url: 'https://x/exe', size: 3 },
    ],
    'linux',
    'x64',
  );
  assert.equal(picked?.name, 'GateLoom-0.83.0-linux-x64.deb');
});

test('renderProgressBar formats bounded percentage bars cleanly', () => {
  assert.match(renderProgressBar(0, 10), /^\[░{10}\]   0%$/);
  assert.match(renderProgressBar(50, 10), /^\[█{5}░{5}\]  50%$/);
  assert.match(renderProgressBar(150, 10), /^\[█{10}\] 100%$/);
});
