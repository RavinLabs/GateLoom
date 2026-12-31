import assert from 'node:assert/strict';
import test from 'node:test';
import { isValidCliCallbackUrl } from '../../src/cli/auth/browserLogin.js';

test('isValidCliCallbackUrl allows only http://127.0.0.1:<port>/callback', () => {
  assert.equal(isValidCliCallbackUrl('http://127.0.0.1:43210/callback'), true);
  assert.equal(isValidCliCallbackUrl('http://127.0.0.1:8080/callback'), true);
  // Reject non-loopback, https, missing port, wrong path, or evil hosts
  assert.equal(isValidCliCallbackUrl('https://evil.example/callback'), false);
  assert.equal(isValidCliCallbackUrl('http://evil.example:8080/callback'), false);
  assert.equal(isValidCliCallbackUrl('http://localhost:8080/callback'), false);
  assert.equal(isValidCliCallbackUrl('http://127.0.0.1/callback'), false);
  assert.equal(isValidCliCallbackUrl('http://127.0.0.1:8080/other'), false);
  assert.equal(isValidCliCallbackUrl('javascript:alert(1)'), false);
});
