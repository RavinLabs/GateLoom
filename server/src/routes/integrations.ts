import type { Express, Request } from 'express';
import { getGhStatus, getGhToken, listGhRepos, startGhLogin } from '../ghCli.js';
import { GitHubApiError } from '../githubApi.js';
import {
  dispatchWorkflow,
  fetchGitHubActivity,
  getPullRequestFiles,
  listPullRequests,
  listWorkflowRuns,
  listWorkflows,
  rerunWorkflowRun,
} from '../githubOpsApi.js';
import { LlmDiscoveryError, discoverModels, testProviderConnection } from '../llmDiscovery.js';
import { handleMcpRpc, type RpcRequest } from '../mcp/protocol.js';
function isHostGhAllowed(): boolean {
  return process.env.GATELOOM_REQUIRE_AUTH !== '1';
}
function resolveGithubToken(req: Request): string | null {
  const headerToken = req.header('x-gateloom-github-token')?.trim();
  if (headerToken) return headerToken;
  return isHostGhAllowed() ? getGhToken() : null;
}
/**
 * Integration routes: LLM model discovery/test, remote MCP (Streamable HTTP, stateless),
 * and GitHub operations (host `gh` CLI strictly disabled when `GATELOOM_REQUIRE_AUTH=1`).
 */
export function registerIntegrationRoutes(app: Express): void {
  app.get('/api/github/gh-status', (_req, res) => {
    if (!isHostGhAllowed()) {
      res.json({
        available: false,
        authenticated: false,
        detail: 'Host gh CLI is disabled in SaaS mode. Sign in with GitHub instead.',
      });
      return;
    }
    res.json(getGhStatus());
  });
  app.get('/api/github/activity', async (req, res) => {
    const token = resolveGithubToken(req);
    if (!token) {
      res.status(401).json({ error: 'Connect GitHub to view contribution activity.' });
      return;
    }
    try {
      const activity = await fetchGitHubActivity(token);
      res.json(activity);
    } catch (err) {
      const status = err instanceof GitHubApiError ? (err.status ?? 400) : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Activity fetch failed' });
    }
  });
  app.post('/api/github/gh-login/start', async (_req, res) => {
    if (!isHostGhAllowed()) {
      res.status(403).json({ ok: false, error: 'Host gh CLI is disabled in SaaS mode. Sign in with GitHub instead.' });
      return;
    }
    const result = await startGhLogin();
    res.json(result);
  });
  app.get('/api/github/gh-repos', (_req, res) => {
    if (!isHostGhAllowed()) {
      res.status(403).json({ error: 'Host gh CLI is disabled in SaaS mode.', repos: [] });
      return;
    }
    const { repos, error } = listGhRepos();
    if (error) {
      res.status(400).json({ error, repos: [] });
      return;
    }
    res.json({ repos });
  });
  app.get('/api/github/pulls', async (req, res) => {
    const token = resolveGithubToken(req);
    if (!token) {
      res.status(401).json({ error: 'Connect GitHub (token or gh CLI) first.' });
      return;
    }
    try {
      const repo = String(req.query.repo ?? '').trim();
      const rawState = String(req.query.state ?? 'open');
      const state = rawState === 'closed' || rawState === 'all' ? rawState : 'open';
      const pulls = await listPullRequests(token, repo, state);
      res.json({ repo, pulls });
    } catch (err) {
      const status = err instanceof GitHubApiError ? (err.status ?? 400) : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'PR lookup failed' });
    }
  });
  app.get('/api/github/pulls/:number/files', async (req, res) => {
    const token = resolveGithubToken(req);
    if (!token) {
      res.status(401).json({ error: 'Connect GitHub (token or gh CLI) first.' });
      return;
    }
    try {
      const repo = String(req.query.repo ?? '').trim();
      const prNum = Number(req.params.number);
      const files = await getPullRequestFiles(token, repo, prNum);
      res.json({ repo, number: prNum, files });
    } catch (err) {
      const status = err instanceof GitHubApiError ? (err.status ?? 400) : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'PR files lookup failed' });
    }
  });
  app.get('/api/github/actions/workflows', async (req, res) => {
    const token = resolveGithubToken(req);
    if (!token) {
      res.status(401).json({ error: 'Connect GitHub (token or gh CLI) first.' });
      return;
    }
    try {
      const repo = String(req.query.repo ?? '').trim();
      const workflows = await listWorkflows(token, repo);
      res.json({ repo, workflows });
    } catch (err) {
      const status = err instanceof GitHubApiError ? (err.status ?? 400) : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Workflows lookup failed' });
    }
  });
  app.get('/api/github/actions/runs', async (req, res) => {
    const token = resolveGithubToken(req);
    if (!token) {
      res.status(401).json({ error: 'Connect GitHub (token or gh CLI) first.' });
      return;
    }
    try {
      const repo = String(req.query.repo ?? '').trim();
      const runs = await listWorkflowRuns(token, repo);
      res.json({ repo, runs });
    } catch (err) {
      const status = err instanceof GitHubApiError ? (err.status ?? 400) : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Workflow runs lookup failed' });
    }
  });
  app.post('/api/github/actions/dispatch', async (req, res) => {
    const token = resolveGithubToken(req);
    if (!token) {
      res.status(401).json({ error: 'Connect GitHub (token or gh CLI) first.' });
      return;
    }
    try {
      const body = (req.body ?? {}) as { repo?: unknown; workflowId?: unknown; ref?: unknown };
      const result = await dispatchWorkflow(
        token,
        String(body.repo ?? ''),
        String(body.workflowId ?? ''),
        typeof body.ref === 'string' && body.ref.trim() ? body.ref.trim() : 'main'
      );
      res.json(result);
    } catch (err) {
      const status = err instanceof GitHubApiError ? (err.status ?? 400) : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Workflow dispatch failed' });
    }
  });
  app.post('/api/github/actions/runs/:runId/rerun', async (req, res) => {
    const token = resolveGithubToken(req);
    if (!token) {
      res.status(401).json({ error: 'Connect GitHub (token or gh CLI) first.' });
      return;
    }
    try {
      const body = (req.body ?? {}) as { repo?: unknown };
      const result = await rerunWorkflowRun(token, String(body.repo ?? ''), Number(req.params.runId));
      res.json(result);
    } catch (err) {
      const status = err instanceof GitHubApiError ? (err.status ?? 400) : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Workflow rerun failed' });
    }
  });
  /**
   * Remote MCP (Streamable HTTP, stateless).
   * Optional bearer auth: set GATELOOM_MCP_TOKEN on the server to require
   * `Authorization: Bearer <token>` from remote MCP clients.
   */
  app.all('/mcp', async (req, res) => {
    const expected = process.env.GATELOOM_MCP_TOKEN;
    if (expected && req.header('authorization') !== `Bearer ${expected}`) {
      res.status(401).json({ error: 'Unauthorized: valid MCP bearer token required.' });
      return;
    }
    if (req.method === 'GET') {
      res.json({ transport: 'streamable-http (stateless)', endpoint: '/mcp', auth: expected ? 'bearer-required' : 'open' });
      return;
    }
    const body = req.body as RpcRequest | RpcRequest[];
    try {
      if (Array.isArray(body)) {
        const responses = (await Promise.all(body.map((r) => handleMcpRpc(r)))).filter(Boolean);
        res.json(responses);
        return;
      }
      const response = await handleMcpRpc(body);
      if (!response) {
        res.status(202).end();
        return;
      }
      res.json(response);
    } catch (err) {
      res.status(500).json({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32603, message: err instanceof Error ? err.message : 'Internal error' },
      });
    }
  });
  app.post('/api/llm/models', async (req, res) => {
    try {
      const body = (req.body ?? {}) as { baseUrl?: unknown; apiKey?: unknown };
      const baseUrl = String(body.baseUrl ?? '');
      const apiKey = typeof body.apiKey === 'string' && body.apiKey ? body.apiKey : undefined;
      const models = await discoverModels(baseUrl, apiKey);
      res.json({ models });
    } catch (err) {
      const status = err instanceof LlmDiscoveryError ? 400 : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Model discovery failed' });
    }
  });
  app.post('/api/llm/test', async (req, res) => {
    try {
      const body = (req.body ?? {}) as { baseUrl?: unknown; apiKey?: unknown };
      const baseUrl = String(body.baseUrl ?? '');
      const apiKey = typeof body.apiKey === 'string' && body.apiKey ? body.apiKey : undefined;
      const result = await testProviderConnection(baseUrl, apiKey);
      res.json(result);
    } catch (err) {
      const status = err instanceof LlmDiscoveryError ? 400 : 500;
      res.status(status).json({ ok: false, error: err instanceof Error ? err.message : 'Connection test failed' });
    }
  });
}
