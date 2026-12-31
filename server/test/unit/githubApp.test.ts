import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { test } from 'node:test';
import {
  buildNestedTree,
  isSecretRepoPath,
  signGitHubAppJwt,
  verifyGitHubWebhookSignature,
} from '../../src/github/githubApp.js';

test('signGitHubAppJwt produces a valid RS256 JWT verifiable with public key', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();

  const jwt = signGitHubAppJwt('123456', privPem, 1_700_000_000);
  const parts = jwt.split('.');
  assert.equal(parts.length, 3);
  const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as { alg: string; typ: string };
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as { iss: string; iat: number; exp: number };
  assert.equal(header.alg, 'RS256');
  assert.equal(payload.iss, '123456');
  assert.equal(payload.exp - payload.iat, 600);
  const verified = crypto.verify(
    'RSA-SHA256',
    Buffer.from(`${parts[0]}.${parts[1]}`),
    pubPem,
    Buffer.from(parts[2], 'base64url'),
  );
  assert.equal(verified, true);
});

test('verifyGitHubWebhookSignature verifies HMAC-SHA256 in constant time', () => {
  const body = Buffer.from('{"repository":{"full_name":"RavinLabs/GateLoom"}}', 'utf8');
  const secret = 'whsec_test_secret_123';
  const sig = `sha256=${crypto.createHmac('sha256', secret).update(body).digest('hex')}`;
  assert.equal(verifyGitHubWebhookSignature(body, sig, secret), true);
  assert.equal(verifyGitHubWebhookSignature(body, sig, 'wrong_secret'), false);
  assert.equal(verifyGitHubWebhookSignature(body, 'sha256=deadbeef', secret), false);
});

test('buildNestedTree groups folders, ignores node_modules/.env, and filters secrets', () => {
  assert.equal(isSecretRepoPath('.env'), true);
  assert.equal(isSecretRepoPath('apps/api/.env.production'), true);
  assert.equal(isSecretRepoPath('certs/server.pem'), true);
  assert.equal(isSecretRepoPath('.github/workflows/ci.yml'), false);

  const tree = buildNestedTree([
    { path: '.github/workflows/ci.yml', type: 'blob', size: 400 },
    { path: 'Dockerfile', type: 'blob', size: 220 },
    { path: 'node_modules/pkg/index.js', type: 'blob', size: 100 },
    { path: '.env.local', type: 'blob', size: 80 },
  ]);
  assert.equal(tree.length, 2);
  assert.equal(tree[0].kind, 'dir');
  assert.equal(tree[0].name, '.github');
  assert.equal(tree[0].children?.[0].name, 'workflows');
  assert.equal(tree[0].children?.[0].children?.[0].name, 'ci.yml');
  assert.equal(tree[1].name, 'Dockerfile');
});
