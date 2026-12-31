import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execAgentTool } from '../../src/composer/agentTools.js';
import { parseGitHubSlug } from '../../src/routes/workspace.js';
import type { ProviderConfig } from '../../src/config.js';
import type { RunStore } from '../../src/core/store.js';

const detCfg: ProviderConfig = {
  mode: 'deterministic_fallback',
  baseUrl: 'https://llm.example.test/v1',
  model: 'test-model',
  fastModel: 'test-model',
  strongModel: 'test-model',
  timeoutMs: 5000,
  maxCallsPerScan: 2,
};

function fakeStore(): RunStore {
  return { list: () => [], get: () => undefined, save: () => {}, remove: () => false, clear: () => 0 } as unknown as RunStore;
}

test('parseGitHubSlug extracts owner/repo from HTTPS and SSH remotes and rejects non-GitHub', () => {
  assert.equal(parseGitHubSlug('https://github.com/RavinLabs/GateLoom.git'), 'RavinLabs/GateLoom');
  assert.equal(parseGitHubSlug('https://github.com/RavinLabs/GateLoom/'), 'RavinLabs/GateLoom');
  assert.equal(parseGitHubSlug('git@github.com:RavinLabs/GateLoom.git'), 'RavinLabs/GateLoom');
  assert.equal(parseGitHubSlug('https://gitlab.com/org/repo.git'), null);
});

test('GitHub tools reject targeting a different repo than workspaceContext.linkedRepo', async () => {
  await assert.rejects(
    execAgentTool(
      'gateloom_list_prs',
      { repo: 'other-org/wrong-repo' },
      {
        store: fakeStore(),
        providerConfig: detCfg,
        githubToken: 'fake-token',
        workspaceContext: { mode: 'local', localPath: '/tmp/repo', linkedRepo: 'RavinLabs/GateLoom' },
      }
    ),
    /Refusing to target "other-org\/wrong-repo" while active workspace is linked to "RavinLabs\/GateLoom"/
  );
});
