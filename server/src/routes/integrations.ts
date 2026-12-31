import type { Express, Request } from 'express';
import type { AuthDb } from '../auth/authDb.js';
import type { ProviderConfig } from '../config.js';
import { getGhStatus, getGhToken, listGhRepos, startGhLogin } from '../github/ghCli.js';
import { GitHubApiError } from '../github/githubApi.js';
import {
  dispatchWorkflow,
  fetchGitHubActivity,
  getPullRequestFiles,
  listPullRequests,
  listWorkflowRuns,
  listWorkflows,
  rerunWorkflowRun,
} from '../github/githubOpsApi.js';
import { LlmDiscoveryError, discoverModels, resolveApiKeyForBaseUrl, testProviderConnection } from '../llm/llmDiscovery.js';
import { getCatalogStatus, getModelsDevCatalog } from '../llm/modelMetadataCatalog.js';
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
export function registerIntegrationRoutes(app: Express, authDb?: AuthDb, providerConfig?: ProviderConfig): void {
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
   * Remote MCP (Streamable HTTP, stateless, multi-tenant).
   * In SaaS mode (`GATELOOM_REQUIRE_AUTH=1`), requires a valid per-user MCP/session
   * token (`Authorization: Bearer gl_mcp_...`) so every user is isolated to their own `tenant_id`.
   * Includes per-tenant sliding-window rate limiting and metadata-only audit logging
   * (tool name + user ID + duration — never arguments or secrets).
   */
  const mcpRateBuckets = new Map<string, { count: number; resetAt: number }>();
  const mcpRateLimit = Math.max(10, Number(process.env.GATELOOM_MCP_RATE_LIMIT_PER_MIN ?? 60) || 60);

  function checkMcpRateLimit(bucketKey: string): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    const existing = mcpRateBuckets.get(bucketKey);
    if (!existing || existing.resetAt <= now) {
      if (mcpRateBuckets.size > 5000) {
        for (const [k, v] of mcpRateBuckets) {
          if (v.resetAt <= now) mcpRateBuckets.delete(k);
        }
      }
      mcpRateBuckets.set(bucketKey, { count: 1, resetAt: now + 60_000 });
      return { allowed: true, retryAfterSec: 0 };
    }
    if (existing.count >= mcpRateLimit) {
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)) };
    }
    existing.count += 1;
    return { allowed: true, retryAfterSec: 0 };
  }

  function logMcpToolCalls(reqs: RpcRequest[], tenantId: string, durationMs: number): void {
    if (!authDb) return;
    const userId = tenantId === 'default' ? null : tenantId;
    for (const r of reqs) {
      if (r?.method === 'tools/call') {
        const toolName = String((r.params as { name?: unknown } | undefined)?.name ?? 'unknown').slice(0, 80);
        authDb.logEvent('mcp_tool_called', userId, `${toolName}:${durationMs}ms`);
      }
    }
  }

  app.all('/mcp', async (req, res) => {
    const requireAuth = process.env.GATELOOM_REQUIRE_AUTH === '1';
    const expectedShared = process.env.GATELOOM_MCP_TOKEN?.trim() || '';
    if (req.method === 'GET') {
      res.json({
        transport: 'streamable-http (stateless)',
        endpoint: '/mcp',
        auth: requireAuth || expectedShared ? 'bearer-required' : 'open',
        perUser: Boolean(authDb),
        rateLimitPerMin: mcpRateLimit,
      });
      return;
    }
    const authHeader = req.header('authorization') ?? '';
    const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
    let tenantId = 'default';
    if (bearer && authDb) {
      const user = authDb.verifySession(bearer);
      if (user) {
        tenantId = user.id;
      } else if (expectedShared && bearer === expectedShared) {
        tenantId = 'default';
      } else if (requireAuth || expectedShared) {
        res.status(401).json({ error: 'Unauthorized: valid GateLoom personal MCP token required.' });
        return;
      }
    } else if (expectedShared && bearer === expectedShared) {
      tenantId = 'default';
    } else if (requireAuth || expectedShared) {
      res.status(401).json({ error: 'Unauthorized: sign in to GateLoom and generate a personal MCP token in Settings → Integrations.' });
      return;
    }
    const rl = checkMcpRateLimit(tenantId === 'default' ? `shared:${req.ip ?? 'local'}` : `user:${tenantId}`);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ error: `MCP rate limit exceeded (${mcpRateLimit}/min). Retry in ${rl.retryAfterSec}s.` });
      return;
    }
    const body = req.body as RpcRequest | RpcRequest[];
    const startedAt = Date.now();
    try {
      if (Array.isArray(body)) {
        const responses = (await Promise.all(body.map((r) => handleMcpRpc(r, tenantId)))).filter(Boolean);
        logMcpToolCalls(body, tenantId, Date.now() - startedAt);
        res.json(responses);
        return;
      }
      const response = await handleMcpRpc(body, tenantId);
      logMcpToolCalls([body], tenantId, Date.now() - startedAt);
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
  app.get('/api/llm/catalog/status', (_req, res) => {
    res.json(getCatalogStatus());
  });
  app.post('/api/llm/catalog/refresh', async (_req, res) => {
    const snap = await getModelsDevCatalog(true);
    res.json({ ok: Boolean(snap), ...getCatalogStatus() });
  });
  app.post('/api/llm/models', async (req, res) => {
    try {
      const body = (req.body ?? {}) as { baseUrl?: unknown; apiKey?: unknown };
      const baseUrl = String(body.baseUrl ?? '');
      const requestKey = typeof body.apiKey === 'string' ? body.apiKey : undefined;
      const apiKey = resolveApiKeyForBaseUrl(baseUrl, requestKey, providerConfig);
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
      const requestKey = typeof body.apiKey === 'string' ? body.apiKey : undefined;
      const apiKey = resolveApiKeyForBaseUrl(baseUrl, requestKey, providerConfig);
      const result = await testProviderConnection(baseUrl, apiKey);
      res.json(result);
    } catch (err) {
      const status = err instanceof LlmDiscoveryError ? 400 : 500;
      res.status(status).json({ ok: false, error: err instanceof Error ? err.message : 'Connection test failed' });
    }
  });
}
