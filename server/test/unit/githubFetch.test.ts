import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchGitHubConfigs } from '../../src/github/github.js';
import { validateGitHubToken, listUserRepos, GitHubApiError } from '../../src/github/githubApi.js';
import { getGhToken, listGhRepos, startGhLogin } from '../../src/github/ghCli.js';
import { resolveProviderConfig, buildProviderConfigOverride, ConfigError } from '../../src/config.js';

type FetchFn = typeof fetch;

function stubFetch(handler: (url: string, init?: RequestInit) => Response): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    return handler(url, init);
  }) as FetchFn;
  return () => {
    globalThis.fetch = original;
  };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

test('fetchGitHubConfigs: repo -> default branch -> tree filter -> raw contents', async () => {
  const seen: string[] = [];
  const restore = stubFetch((url) => {
    seen.push(url);
    if (url === 'https://api.github.com/repos/o/r') return json({ default_branch: 'main' });
    if (url.includes('/git/trees/main')) {
      return json({
        tree: [
          { path: 'Dockerfile', type: 'blob' },
          { path: 'docker-compose.yml', type: 'blob' },
          { path: '.github/workflows/ci.yml', type: 'blob' },
          { path: 'src/index.ts', type: 'blob' },
          { path: 'docs', type: 'tree' },
        ],
      });
    }
    if (url.startsWith('https://raw.githubusercontent.com/')) return new Response(`content of ${url.split('/').pop()}`, { status: 200 });
    return json({}, 404);
  });
  try {
    const files = await fetchGitHubConfigs('https://github.com/o/r');
    assert.deepEqual(files.map((f) => f.path), ['Dockerfile', 'docker-compose.yml', '.github/workflows/ci.yml']);
    assert.match(files[0].content, /content of Dockerfile/);
    assert.ok(seen.some((u) => u.includes('raw.githubusercontent.com')));
  } finally {
    restore();
  }
});

test('fetchGitHubConfigs: repo 404 and tree failures throw readable errors', async () => {
  let restore = stubFetch(() => json({ message: 'Not Found' }, 404));
  try {
    await assert.rejects(fetchGitHubConfigs('https://github.com/o/missing'), /HTTP 404/);
  } finally {
    restore();
  }
  restore = stubFetch((url) => {
    if (url === 'https://api.github.com/repos/o/r') return json({ default_branch: 'main' });
    return json({}, 500);
  });
  try {
    await assert.rejects(fetchGitHubConfigs('https://github.com/o/r'), /HTTP 500/);
  } finally {
    restore();
  }
});

test('validateGitHubToken + listUserRepos: success mapping and 401/empty errors', async () => {
  await assert.rejects(validateGitHubToken('  '), /empty/);
  const restore = stubFetch((url) => {
    if (url.endsWith('/user')) return json({ login: 'octocat', id: 42, avatar_url: 'https://x/y.png' });
    if (url.includes('/user/repos')) {
      return json([{ full_name: 'o/r', html_url: 'https://github.com/o/r', private: true, description: null, updated_at: '2026-01-01' }]);
    }
    return json({}, 404);
  });
  try {
    const user = await validateGitHubToken('tok');
    assert.equal(user.login, 'octocat');
    const repos = await listUserRepos('tok');
    assert.equal(repos[0].fullName, 'o/r');
    assert.equal(repos[0].private, true);
  } finally {
    restore();
  }

  const restore401 = stubFetch(() => json({}, 401));
  try {
    await assert.rejects(validateGitHubToken('bad'), (err: unknown) => err instanceof GitHubApiError && (err as GitHubApiError).status === 401);
    await assert.rejects(listUserRepos('bad'), /401/);
  } finally {
    restore401();
  }
});

test('ghFetchJson maps malformed JSON bodies to GitHubApiError with status preserved', async () => {
  const restore = stubFetch(() => new Response('this is not json', { status: 200 }));
  try {
    const { listPullRequests } = await import('../../src/github/githubOpsApi.js');
    await assert.rejects(listPullRequests('tok', 'o/r'), (err: unknown) => {
      assert.ok(err instanceof GitHubApiError);
      assert.equal((err as GitHubApiError).status, 200);
      assert.match((err as Error).message, /Invalid JSON/);
      return true;
    });
  } finally {
    restore();
  }
});

test('ghCli with PATH emptied: status unavailable, login start refuses, token null, repos error shape', async () => {
  const prevPath = process.env.PATH;
  process.env.PATH = '';
  try {
    const { getGhStatus } = await import('../../src/github/ghCli.js');
    const status = getGhStatus();
    assert.equal(status.available, false);
    const login = await startGhLogin();
    assert.equal(login.started, false);
    assert.equal(getGhToken(), null);
    const listed = listGhRepos();
    assert.deepEqual(listed.repos, []);
    assert.ok(listed.error);
  } finally {
    if (prevPath === undefined) delete process.env.PATH;
    else process.env.PATH = prevPath;
  }
});

test('config: invalid numeric env values throw ConfigError; valid bounds accepted', () => {
  assert.throws(() => resolveProviderConfig({ LLM_TIMEOUT_MS: 'abc' }), ConfigError);
  assert.throws(() => resolveProviderConfig({ LLM_MAX_CALLS_PER_SCAN: '0' }), ConfigError);
  assert.throws(() => resolveProviderConfig({ LLM_TIMEOUT_MS: '-5' }), ConfigError);
  const ok = resolveProviderConfig({ LLM_TIMEOUT_MS: '5000', LLM_MAX_CALLS_PER_SCAN: '9' });
  assert.equal(ok.timeoutMs, 5000);
  assert.equal(ok.maxCallsPerScan, 9);
  const overridden = buildProviderConfigOverride(ok, { reasoningEffort: 'xhigh' });
  assert.equal(overridden.reasoningEffort, 'xhigh');
});
