import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('desktop package.json defines valid NSIS, Linux, macOS config decoupled from CLI/TUI', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.main, 'main.cjs');
  assert.equal(pkg.build.appId, 'com.ravinlabs.gateloom');
  assert.equal(pkg.build.productName, 'GateLoom');
  assert.equal(pkg.build.nsis.oneClick, false);
  assert.equal(pkg.build.nsis.allowElevation, true);
  assert.equal(pkg.build.nsis.allowToChangeInstallationDirectory, true);
  assert.equal(pkg.build.nsis.createDesktopShortcut, true);
  assert.equal(pkg.build.nsis.createStartMenuShortcut, true);
  // Electron desktop installer stays strictly separate from standalone CLI/TUI.
  assert.equal(pkg.build.nsis.include, undefined);
  assert.equal(pkg.build.deb.afterInstall, undefined);
  assert.equal(pkg.build.rpm.afterInstall, undefined);
  assert.ok(!pkg.build.extraResources.some((r) => r.from === 'bin'), 'bin must not be bundled in desktop');
});

test('every local module required by main/preload/updater is packaged into app.asar', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const packaged = new Set(pkg.build.files);
  const sources = ['main.cjs', 'preload.cjs', 'updater.cjs'];
  for (const src of sources) {
    assert.ok(packaged.has(src), `${src} must be listed in build.files`);
    const code = fs.readFileSync(path.join(root, src), 'utf8');
    for (const [, rel] of code.matchAll(/require\(\s*['"]\.\/([^'"]+)['"]\s*\)/g)) {
      assert.ok(packaged.has(rel), `${src} requires ./${rel} but build.files does not package it`);
      assert.ok(fs.existsSync(path.join(root, rel)), `./${rel} required by ${src} does not exist`);
    }
  }
});

test('all referenced desktop assets and installer scripts exist and are non-empty', () => {
  const required = [
    'main.cjs',
    'preload.cjs',
    'assets/icon.png',
    'assets/icon.ico',
    'assets/com.ravinlabs.gateloom.metainfo.xml',
    'assets/installerSidebar.bmp',
    'assets/installerHeader.bmp',
    'scripts/installer.nsh',
    'scripts/after-install.sh',
    'scripts/after-remove.sh',
    'bin/gateloom',
    'bin/gateloom.cmd',
  ];
  for (const rel of required) {
    const full = path.join(root, rel);
    assert.ok(fs.existsSync(full), `missing ${rel}`);
    assert.ok(fs.statSync(full).size > 0, `empty ${rel}`);
  }
});

test('main.cjs and preload.cjs wire expected IPC channels cleanly', () => {
  const mainSrc = fs.readFileSync(path.join(root, 'main.cjs'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(root, 'preload.cjs'), 'utf8');
  for (const ch of ['gateloom:pick-folder', 'gateloom:open-data-dir', 'gateloom:clear-cache']) {
    assert.ok(mainSrc.includes(ch), `main.cjs missing ${ch}`);
    assert.ok(preloadSrc.includes(ch), `preload.cjs missing ${ch}`);
  }
  assert.ok(mainSrc.includes('contextIsolation: true'), 'contextIsolation enabled');
  assert.ok(mainSrc.includes('nodeIntegration: false'), 'nodeIntegration disabled');
  assert.ok(!mainSrc.includes('CLI_COMMANDS'), 'CLI/TUI pass-through removed from Electron');
});

test('installer.nsh defines both customInstall and customUnInstall PATH hooks', () => {
  const nsh = fs.readFileSync(path.join(root, 'scripts/installer.nsh'), 'utf8');
  assert.match(nsh, /!macro customInstall/);
  assert.match(nsh, /!macro customUnInstall/);
  assert.match(nsh, /\$INSTDIR\\resources\\bin/);
});
