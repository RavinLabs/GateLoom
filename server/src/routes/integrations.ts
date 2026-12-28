import type { Express } from 'express';
import { getGhStatus, listGhRepos, startGhLogin } from '../ghCli.js';
import { LlmDiscoveryError, discoverModels, testProviderConnection } from '../llmDiscovery.js';
import { handleMcpRpc, type RpcRequest } from '../mcp/protocol.js';

/**
 * Integration routes: native GitHub CLI status/login/repos, LLM model
 * discovery/test, and remote MCP (Streamable HTTP, stateless).
 */
export function registerIntegrationRoutes(app: Express): void {
  app.get('/api/github/gh-status', (_req, res) => {
    res.json(getGhStatus());
  });

  app.post('/api/github/gh-login/start', async (_req, res) => {
    const result = await startGhLogin();
    res.json(result);
  });

  app.get('/api/github/gh-repos', (_req, res) => {
    const { repos, error } = listGhRepos();
    if (error) {
      res.status(400).json({ error, repos: [] });
      return;
    }
    res.json({ repos });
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
