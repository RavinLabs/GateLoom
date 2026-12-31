import assert from 'node:assert/strict';
import test from 'node:test';
import {
  commentOnPullRequest,
  createRepoBranch,
  getPullRequestDiff,
  listRepoBranches,
  parseOwnerRepo,
  searchRepoCode,
} from '../../src/github/githubPowerOps.js';
import { shouldRequestPermission } from '../../src/composer/permissions.js';

test('parseOwnerRepo accepts HTTPS URLs, .git suffix, and owner/repo slugs', () => {
  assert.deepEqual(parseOwnerRepo('https://github.com/RavinLabs/Corridor-Audit'), { owner: 'RavinLabs', repo: 'Corridor-Audit' });
  assert.deepEqual(parseOwnerRepo('https://github.com/RavinLabs/GateLoom.git'), { owner: 'RavinLabs', repo: 'GateLoom' });
  assert.deepEqual(parseOwnerRepo('RavinLabs/FAIM'), { owner: 'RavinLabs', repo: 'FAIM' });
  assert.throws(() => parseOwnerRepo('not-a-repo'));
});

test('permissions require confirmation for new mutating GitHub tools in ask & auto mode', () => {
  for (const tool of ['gateloom_github_comment_pr', 'gateloom_github_create_branch', 'gateloom_github_bump_cve_pr']) {
    assert.equal(shouldRequestPermission(tool, {}, 'ask'), true);
    assert.equal(shouldRequestPermission(tool, {}, 'auto'), true);
    assert.equal(shouldRequestPermission(tool, {}, 'full'), false);
  }
  assert.equal(shouldRequestPermission('gateloom_github_list_branches', {}, 'ask'), false);
  assert.equal(shouldRequestPermission('gateloom_github_search_code', {}, 'ask'), false);
});

test('githubPowerOps helpers work cleanly against mocked GitHub REST API', async () => {
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/pulls/7')) return new Response('diff --git a/x b/x\n', { status: 200 });
      if (u.includes('/issues/7/comments') && init?.method === 'POST') {
        return new Response(JSON.stringify({ id: 99, html_url: 'https://github.com/a/b/pull/7#issuecomment-99' }), { status: 201 });
      }
      if (u.endsWith('/branches?per_page=100')) {
        return new Response(JSON.stringify([{ name: 'main', protected: true, commit: { sha: 'abc123' } }]), { status: 200 });
      }
      if (u.includes('/git/ref/heads/main')) {
        return new Response(JSON.stringify({ object: { sha: 'abc123' } }), { status: 200 });
      }
      if (u.endsWith('/git/refs') && init?.method === 'POST') {
        return new Response(JSON.stringify({ ref: 'refs/heads/feat/fix' }), { status: 201 });
      }
      if (u.includes('/search/code')) {
        return new Response(JSON.stringify({ items: [{ path: 'src/a.ts', html_url: 'https://github.com/a/b/blob/main/src/a.ts', score: 1 }] }), { status: 200 });
      }
      return new Response('not found', { status: 404 });
    }) as typeof fetch;

    const diff = await getPullRequestDiff('a', 'b', 7, 'tok');
    assert.ok(diff.diff.includes('diff --git'));

    const comment = await commentOnPullRequest('a', 'b', 7, 'Looks good', 'tok');
    assert.equal(comment.id, 99);

    const branches = await listRepoBranches('a', 'b', 'tok');
    assert.equal(branches[0].name, 'main');
    assert.equal(branches[0].protected, true);

    const created = await createRepoBranch('a', 'b', 'feat/fix', 'main', 'tok');
    assert.equal(created.ref, 'refs/heads/feat/fix');

    const matches = await searchRepoCode('a', 'b', 'eval(', 'tok');
    assert.equal(matches.length, 1);
    assert.equal(matches[0].path, 'src/a.ts');
  } finally {
    globalThis.fetch = origFetch;
  }
});
