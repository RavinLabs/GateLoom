import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveGitHubToken } from '../../src/composer/agentTools.js';

test('resolveGitHubToken returns explicit githubToken when no installationId is set', async () => {
  const token = await resolveGitHubToken({ githubToken: 'ghp_explicit_test_token' });
  assert.equal(token, 'ghp_explicit_test_token');
});

test('resolveGitHubToken falls back cleanly to explicit githubToken if installation mint fails', async () => {
  const token = await resolveGitHubToken({
    githubInstallationId: '99999999',
    githubToken: 'ghp_fallback_token',
  });
  assert.equal(token, 'ghp_fallback_token');
});

test('resolveGitHubToken throws clear error when required and no installation/token exists', async () => {
  const prevPath = process.env.PATH;
  process.env.PATH = '';
  try {
    await assert.rejects(
      () => resolveGitHubToken({}, { required: true, message: 'Connect GitHub App first.' }),
      /Connect GitHub App first\./,
    );
  } finally {
    process.env.PATH = prevPath;
  }
});
