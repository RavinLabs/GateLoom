import assert from 'node:assert/strict';
import test from 'node:test';
import { AGENT_TOOL_SCHEMAS, execAgentTool } from '../../src/composer/agentTools.js';
import { RunStore } from '../../src/core/store.js';
import { resolveProviderConfig } from '../../src/config.js';

test('AGENT_TOOL_SCHEMAS includes all 3 direct GitHub App tools', () => {
  const names = new Set(AGENT_TOOL_SCHEMAS.map((t) => t.function.name));
  assert.ok(names.has('gateloom_github_list_repos'));
  assert.ok(names.has('gateloom_github_read_file'));
  assert.ok(names.has('gateloom_github_create_pr'));
});

test('GitHub App Composer tools enforce installation link and block secret file paths', async () => {
  const deps = {
    store: new RunStore(),
    providerConfig: resolveProviderConfig(),
  };
  await assert.rejects(
    () => execAgentTool('gateloom_github_list_repos', {}, deps),
    /No GitHub App installation connected/i,
  );
  await assert.rejects(
    () => execAgentTool('gateloom_github_read_file', { repo: 'org/app', path: '.env' }, deps),
    /Refusing to read secret file path/i,
  );
  await assert.rejects(
    () => execAgentTool('gateloom_github_create_pr', { repo: 'org/app', files: [] }, deps),
    /non-empty files/i,
  );
});
