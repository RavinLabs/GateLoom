import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseGhAuthStatus, parseGhRepoList } from '../../src/github/ghCli.js';

test('parseGhAuthStatus parses authenticated, unauthenticated, and non-zero exit outputs', () => {
  const ok = parseGhAuthStatus(
    'github.com\n  ✓ Logged in to github.com account RavinLabs (keyring)\n  - Active account: true\n',
    0
  );
  assert.deepEqual(ok, { authenticated: true, host: 'github.com', login: 'RavinLabs' });

  const badExit = parseGhAuthStatus('Logged in to github.com account RavinLabs', 1);
  assert.deepEqual(badExit, { authenticated: false });

  const noLogin = parseGhAuthStatus('You are not logged into any GitHub hosts.', 0);
  assert.deepEqual(noLogin, { authenticated: false });
});

test('parseGhRepoList handles valid rows, fallbacks, malformed JSON, and non-arrays', () => {
  const valid = JSON.stringify([
    {
      nameWithOwner: 'RavinLabs/GateLoom',
      url: 'https://github.com/RavinLabs/GateLoom',
      isPrivate: false,
      description: 'CI/CD security verifier',
      updatedAt: '2026-12-28T00:00:00Z',
    },
    {
      nameWithOwner: 'RavinLabs/PrivateOnly',
      isPrivate: true,
    },
    {
      // Missing nameWithOwner -> filtered out
      isPrivate: false,
    },
  ]);

  const parsed = parseGhRepoList(valid);
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[0], {
    fullName: 'RavinLabs/GateLoom',
    url: 'https://github.com/RavinLabs/GateLoom',
    isPrivate: false,
    description: 'CI/CD security verifier',
    updatedAt: '2026-12-28T00:00:00Z',
  });
  assert.deepEqual(parsed[1], {
    fullName: 'RavinLabs/PrivateOnly',
    url: 'https://github.com/RavinLabs/PrivateOnly',
    isPrivate: true,
    description: null,
    updatedAt: '',
  });

  assert.deepEqual(parseGhRepoList('not-json'), []);
  assert.deepEqual(parseGhRepoList('{"oops":true}'), []);
});
