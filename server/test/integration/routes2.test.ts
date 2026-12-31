import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { app } from '../../src/app.js';

async function withServer<T>(fn: (base: string) => Promise<T>): Promise<T> {
  const server: Server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

function stubExternalFetch(handler: (url: string, init?: RequestInit) => Response | null): () => void {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.startsWith('http://127.0.0.1')) return realFetch(input as never, init);
    const canned = handler(url, init);
    if (canned) return canned;
    return jsonRes({}, 404);
  }) as typeof fetch;
  return () => {
    globalThis.fetch = realFetch;
  };
}

const TOKEN_HEADERS = { 'x-gateloom-github-token': 'test-token' };

test('workspace routes error branches: missing root, nonexistent dir, secret file, invalid project, missing delete', async () => {
  const prev = process.env.GATELOOM_ALLOW_LOCAL_PATHS;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-ws-err-'));
  fs.writeFileSync(path.join(dir, '.env'), 'SECRET=1', 'utf8');
  try {
    await withServer(async (base) => {
      process.env.GATELOOM_ALLOW_LOCAL_PATHS = '1';

      assert.equal((await fetch(`${base}/api/workspace/tree`)).status, 400);
      assert.equal((await fetch(`${base}/api/workspace/tree?root=${encodeURIComponent('/no/such/dir/xyz')}`)).status, 404);
      assert.equal(
        (await fetch(`${base}/api/workspace/file?root=${encodeURIComponent(dir)}&path=${encodeURIComponent('.env')}`)).status,
        403
      );
      assert.equal(
        (await fetch(`${base}/api/workspace/file?root=${encodeURIComponent(dir)}&path=${encodeURIComponent('missing.txt')}`)).status,
        404
      );
      assert.equal(
        (await fetch(`${base}/api/workspace/file?root=${encodeURIComponent(dir)}`)).status,
        400
      );

      const badProject = await fetch(`${base}/api/workspace/projects`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ path: '' }),
      });
      assert.equal(badProject.status, 400);

      const missingDelete = await fetch(`${base}/api/workspace/projects/no-such-id`, { method: 'DELETE' });
      assert.equal(missingDelete.status, 404);
    });
  } finally {
    if (prev === undefined) delete process.env.GATELOOM_ALLOW_LOCAL_PATHS;
    else process.env.GATELOOM_ALLOW_LOCAL_PATHS = prev;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('integration routes: github error mapping (401/403) via stubbed api.github.com', async () => {
  const restore = stubExternalFetch((url) => {
    if (url.includes('/pulls')) return jsonRes({ message: 'Bad credentials' }, 401);
    if (url.includes('/actions/workflows')) return jsonRes({ message: 'Forbidden' }, 403);
    return null;
  });
  try {
    await withServer(async (base) => {
      const pulls = await fetch(`${base}/api/github/pulls?repo=o/r`, { headers: TOKEN_HEADERS });
      assert.equal(pulls.status, 401);
      const workflows = await fetch(`${base}/api/github/actions/workflows?repo=o/r`, { headers: TOKEN_HEADERS });
      assert.equal(workflows.status, 403);
    });
  } finally {
    restore();
  }
});

test('integration routes: activity parses GraphQL calendar via stub', async () => {
  const restore = stubExternalFetch((url) => {
    if (url.includes('api.github.com/graphql')) {
      return jsonRes({
        data: {
          viewer: {
            login: 'octocat',
            contributionsCollection: {
              contributionCalendar: {
                totalContributions: 12,
                weeks: [
                  {
                    contributionDays: [
                      { date: '2026-12-20', contributionCount: 0 },
                      { date: '2026-12-21', contributionCount: 4 },
                      { date: '2026-12-22', contributionCount: 8 },
                    ],
                  },
                ],
              },
            },
          },
        },
      });
    }
    return null;
  });
  try {
    await withServer(async (base) => {
      const res = await fetch(`${base}/api/github/activity`, { headers: TOKEN_HEADERS });
      assert.equal(res.status, 200);
      const body = (await res.json()) as { login: string; totalContributions: number; weeks: Array<Array<{ level: number }>> };
      assert.equal(body.login, 'octocat');
      assert.equal(body.totalContributions, 12);
      assert.equal(body.weeks[0][2].level, 4);
      assert.equal(body.weeks[0][0].level, 0);
    });
  } finally {
    restore();
  }
});

test('remote MCP HTTP: info, batch requests, notification 202, unknown method error', async () => {
  await withServer(async (base) => {
    const info = (await (await fetch(`${base}/mcp`)).json()) as { endpoint: string; transport: string };
    assert.equal(info.endpoint, '/mcp');
    assert.match(info.transport, /streamable-http/);

    const batch = (await (
      await fetch(`${base}/mcp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify([
          { jsonrpc: '2.0', id: 1, method: 'ping' },
          { jsonrpc: '2.0', id: 2, method: 'tools/list' },
        ]),
      })
    ).json()) as Array<{ id: number; result?: Record<string, unknown>; error?: { code: number } }>;
    assert.equal(batch.length, 2);
    assert.ok(Array.isArray((batch[1].result?.tools as unknown[]) ?? []));

    const notification = await fetch(`${base}/mcp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
    });
    assert.equal(notification.status, 202);

    const unknown = (await (
      await fetch(`${base}/mcp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'bogus/method' }),
      })
    ).json()) as { error: { code: number } };
    assert.equal(unknown.error.code, -32601);
  });
});

test('llm routes: models discovery success + test connection via stubbed provider', async () => {
  const restore = stubExternalFetch((url) => {
    if (url === 'https://provider.test/v1/models') {
      return jsonRes({ data: [{ id: 'model-a', context_length: 65_536, supported_parameters: ['tools'] }, { id: 'model-b' }] });
    }
    return null;
  });
  try {
    await withServer(async (base) => {
      const models = (await (
        await fetch(`${base}/api/llm/models`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ baseUrl: 'https://provider.test/v1', apiKey: 'sk-x' }),
        })
      ).json()) as { models: Array<{ id: string; contextWindowTokens?: number; supportedParameters?: string[] }> };
      assert.deepEqual(models.models.map((m) => m.id), ['model-a', 'model-b']);
      assert.equal(models.models[0].contextWindowTokens, 65_536);
      assert.deepEqual(models.models[0].supportedParameters, ['tools']);

      const testRes = (await (
        await fetch(`${base}/api/llm/test`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ baseUrl: 'https://provider.test/v1', apiKey: 'sk-x' }),
        })
      ).json()) as { ok: boolean; modelCount: number };
      assert.equal(testRes.ok, true);
      assert.equal(testRes.modelCount, 2);
    });
  } finally {
    restore();
  }
});

test('gh routes respond with documented shapes on this machine', async () => {
  await withServer(async (base) => {
    const status = (await (await fetch(`${base}/api/github/gh-status`)).json()) as {
      available: boolean;
      authenticated: boolean;
      detail: string;
    };
    assert.equal(typeof status.available, 'boolean');
    assert.equal(typeof status.detail, 'string');

    const reposRes = await fetch(`${base}/api/github/gh-repos`);
    const reposBody = (await reposRes.json()) as { repos?: unknown[]; error?: string };
    assert.ok(reposRes.status === 200 ? Array.isArray(reposBody.repos) : typeof reposBody.error === 'string');
  });
});
