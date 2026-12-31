import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseGhRepoList } from '../../src/github/ghCli.js';
import { handleMcpRpc } from '../../src/mcp/protocol.js';

test('handleMcpRpc: initialize returns gateloom serverInfo', async () => {
  const res = await handleMcpRpc({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2024-11-05' },
  });
  assert.equal(res?.result?.serverInfo !== undefined, true);
  assert.equal((res?.result?.serverInfo as { name: string }).name, 'gateloom');
});

test('handleMcpRpc: notifications return null, unknown methods error -32601', async () => {
  assert.equal(await handleMcpRpc({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
  const res = await handleMcpRpc({ jsonrpc: '2.0', id: 9, method: 'bogus/method' });
  assert.equal(res?.error?.code, -32601);
});

test('handleMcpRpc: tools/call gateloom_doctor works without network', async () => {
  const res = await handleMcpRpc({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: { name: 'gateloom_doctor', arguments: {} },
  });
  assert.equal(res?.result?.isError, false);
  const content = res?.result?.content as Array<{ text: string }>;
  assert.match(content[0].text, /llmMode/);
});

test('parseGhRepoList parses gh repo list --json output', () => {
  const repos = parseGhRepoList(
    JSON.stringify([
      { nameWithOwner: 'RavinLabs/GateLoom', url: 'https://github.com/RavinLabs/GateLoom', isPrivate: false, description: 'x', updatedAt: '2026-12-28' },
      { nameWithOwner: 'RavinLabs/secret', url: 'https://github.com/RavinLabs/secret', isPrivate: true, description: null, updatedAt: '2026-12-01' },
    ])
  );
  assert.equal(repos.length, 2);
  assert.equal(repos[0].fullName, 'RavinLabs/GateLoom');
  assert.equal(repos[1].isPrivate, true);
  assert.deepEqual(parseGhRepoList('not json'), []);
});
