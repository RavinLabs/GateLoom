import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeToolOutputForLlm } from '../../src/composer/agentLoop.js';
import { resolveScopedLocalPath } from '../../src/composer/agentTools.js';

test('sanitizeToolOutputForLlm strips embedded data:image base64 inside mixed strings', () => {
  const embedded = `prefix {"img":"data:image/png;base64,${'A'.repeat(400)}"} suffix`;
  const cleaned = sanitizeToolOutputForLlm(embedded) as string;
  assert.ok(cleaned.includes('[omitted inline image data URL:'));
  assert.ok(cleaned.includes('prefix'));
  assert.ok(cleaned.includes('suffix'));
  assert.equal(cleaned.includes('AAAA'.repeat(20)), false);
});

test('resolveScopedLocalPath blocks traversal outside active workspace root and allows nested paths', () => {
  const deps = { workspaceContext: { mode: 'local' as const, localPath: '/tmp/ws-root' } };
  assert.equal(resolveScopedLocalPath('/tmp/ws-root/src/index.ts', deps), '/tmp/ws-root/src/index.ts');
  assert.throws(() => resolveScopedLocalPath('/tmp/ws-root/../../etc/passwd', deps), /outside active workspace root/i);
  assert.throws(() => resolveScopedLocalPath('/etc/shadow', deps), /outside active workspace root/i);
});
