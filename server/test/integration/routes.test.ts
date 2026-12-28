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

/** Stubs api.github.com traffic; everything else passes through to the real fetch. */
function stubGitHubApi(handler: (url: string, init?: RequestInit) => Response | null): () => void {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!url.includes('api.github.com')) return realFetch(input as never, init);
    const canned = handler(url, init);
    if (canned) return canned;
    return jsonRes({}, 404);
  }) as typeof fetch;
  return () => {
    globalThis.fetch = realFetch;
  };
}

const TOKEN_HEADERS = { 'x-gateloom-github-token': 'test-token' };

test('workspace routes: disabled without env flag, CRUD + tree + file with flag on', async () => {
  const prev = process.env.GATELOOM_ALLOW_LOCAL_PATHS;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-ws-routes-'));
  fs.writeFileSync(path.join(dir, 'Dockerfile'), 'FROM node:22\nUSER node\n', 'utf8');
  fs.mkdirSync(path.join(dir, 'sub'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'sub', 'notes.txt'), 'hello workspace', 'utf8');
  let projectId: string | null = null;
  try {
    await withServer(async (base) => {
      delete process.env.GATELOOM_ALLOW_LOCAL_PATHS;
      const statusOff = (await (await fetch(`${base}/api/workspace/status`)).json()) as { localEnabled: boolean };
      assert.equal(statusOff.localEnabled, false);
      assert.equal((await fetch(`${base}/api/workspace/tree?root=${encodeURIComponent(dir)}`)).status, 403);

      process.env.GATELOOM_ALLOW_LOCAL_PATHS = '1';
      const statusOn = (await (await fetch(`${base}/api/workspace/status`)).json()) as { localEnabled: boolean };
      assert.equal(statusOn.localEnabled, true);

      const created = (await (
        await fetch(`${base}/api/workspace/projects`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ path: dir, title: 'Route Test WS' }),
        })
      ).json()) as { project: { id: string } };
      projectId = created.project.id;

      const tree = (await (
        await fetch(`${base}/api/workspace/tree?root=${encodeURIComponent(dir)}&depth=2`)
      ).json()) as { root: string; entries: number; tree: Array<{ name: string }> };
      assert.ok(tree.entries >= 2);
      assert.ok(tree.tree.some((n) => n.name === 'Dockerfile'));

      const file = (await (
        await fetch(`${base}/api/workspace/file?root=${encodeURIComponent(dir)}&path=${encodeURIComponent('sub/notes.txt')}`)
      ).json()) as { content: string };
      assert.match(file.content, /hello workspace/);

      // path traversal blocked
      const traversal = await fetch(
        `${base}/api/workspace/file?root=${encodeURIComponent(dir)}&path=${encodeURIComponent('../secret.txt')}`
      );
      assert.equal(traversal.status, 400);
    });
  } finally {
    if (projectId) {
      process.env.GATELOOM_ALLOW_LOCAL_PATHS = '1';
      await withServer(async (base) => {
        await fetch(`${base}/api/workspace/projects/${projectId}`, { method: 'DELETE' });
      }).catch(() => {});
    }
    if (prev === undefined) delete process.env.GATELOOM_ALLOW_LOCAL_PATHS;
    else process.env.GATELOOM_ALLOW_LOCAL_PATHS = prev;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('integration routes: github pulls/workflows/runs/dispatch/rerun via stubbed GitHub API', async () => {
  const restore = stubGitHubApi((url, init) => {
    const method = init?.method ?? 'GET';
    if (url.includes('/pulls?')) {
      return jsonRes([
        { number: 7, title: 'Fix CI', state: 'open', draft: false, html_url: 'https://github.com/o/r/pull/7', head: { ref: 'feat' }, base: { ref: 'main' }, user: { login: 'dev' } },
      ]);
    }
    if (/\/pulls\/7\/files/.test(url)) return jsonRes([{ filename: 'Dockerfile', status: 'modified', additions: 2, deletions: 1 }]);
    if (url.includes('/actions/workflows')) {
      return jsonRes({ workflows: [{ id: 11, name: 'CI', path: '.github/workflows/ci.yml', state: 'active', html_url: 'https://github.com/o/r/actions' }] });
    }
    if (url.includes('/actions/workflows/11/dispatches')) return new Response(null, { status: 204 });
    if (url.includes('/actions/runs') && method === 'GET') {
      return jsonRes({ workflow_runs: [{ id: 99, name: 'CI', head_branch: 'main', event: 'push', status: 'completed', conclusion: 'success', html_url: 'https://github.com/o/r/actions/runs/99', created_at: '2026-12-28T00:00:00Z' }] });
    }
    if (url.includes('/actions/runs/99/rerun')) return new Response(null, { status: 201 });
    return null;
  });
  try {
    await withServer(async (base) => {
      const pulls = (await (await fetch(`${base}/api/github/pulls?repo=o/r`, { headers: TOKEN_HEADERS })).json()) as { pulls: Array<{ number: number }> };
      assert.equal(pulls.pulls[0].number, 7);

      const files = (await (await fetch(`${base}/api/github/pulls/7/files?repo=o/r`, { headers: TOKEN_HEADERS })).json()) as { files: Array<{ filename: string }> };
      assert.equal(files.files[0].filename, 'Dockerfile');

      const workflows = (await (await fetch(`${base}/api/github/actions/workflows?repo=o/r`, { headers: TOKEN_HEADERS })).json()) as { workflows: Array<{ id: number }> };
      assert.equal(workflows.workflows[0].id, 11);

      const runs = (await (await fetch(`${base}/api/github/actions/runs?repo=o/r`, { headers: TOKEN_HEADERS })).json()) as { runs: Array<{ id: number; conclusion: string | null }> };
      assert.equal(runs.runs[0].conclusion, 'success');

      const dispatch = await fetch(`${base}/api/github/actions/dispatch`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...TOKEN_HEADERS },
        body: JSON.stringify({ repo: 'o/r', workflowId: 11 }),
      });
      assert.equal(dispatch.status, 200);

      const rerun = await fetch(`${base}/api/github/actions/runs/99/rerun`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...TOKEN_HEADERS },
        body: JSON.stringify({ repo: 'o/r' }),
      });
      assert.equal(rerun.status, 200);
    });
  } finally {
    restore();
  }
});

test('remote MCP over HTTP: initialize/call open by default, bearer fence when env token set', async () => {
  const prev = process.env.GATELOOM_MCP_TOKEN;
  try {
    await withServer(async (base) => {
      delete process.env.GATELOOM_MCP_TOKEN;
      const init = (await (
        await fetch(`${base}/mcp`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05' } }),
        })
      ).json()) as { result: { serverInfo: { name: string } } };
      assert.equal(init.result.serverInfo.name, 'gateloom');

      process.env.GATELOOM_MCP_TOKEN = 'route-test-secret';
      const denied = await fetch(`${base}/mcp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'ping' }),
      });
      assert.equal(denied.status, 401);

      const allowed = await fetch(`${base}/mcp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer route-test-secret' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'ping' }),
      });
      assert.equal(allowed.status, 200);
    });
  } finally {
    if (prev === undefined) delete process.env.GATELOOM_MCP_TOKEN;
    else process.env.GATELOOM_MCP_TOKEN = prev;
  }
});
