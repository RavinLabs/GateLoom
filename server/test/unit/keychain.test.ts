import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  deleteKeychainSecret,
  detectKeychainBackend,
  getKeychainSecret,
  setKeychainSecret,
} from '../../src/cli/auth/keychain.js';

test('keychain helper handles unsupported platform cleanly without throwing', () => {
  assert.equal(detectKeychainBackend('win32'), 'none');
  assert.equal(getKeychainSecret('svc', 'acct', 'win32'), null);
  assert.deepEqual(setKeychainSecret('secret', 'svc', 'acct', 'win32'), { backend: 'none', stored: false });
  assert.equal(deleteKeychainSecret('svc', 'acct', 'win32'), false);
});

test('keychain helper rejects empty secrets before calling OS tools', () => {
  const res = setKeychainSecret('   ', 'svc', 'acct', process.platform);
  assert.equal(res.stored, false);
});

test('detectKeychainBackend returns a valid enum on current host', () => {
  const backend = detectKeychainBackend();
  assert.ok(['macos-keychain', 'linux-secret-tool', 'none'].includes(backend));
});
