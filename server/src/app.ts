import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectConfigFiles } from './cli/commands/collect.js';
import { buildProviderConfigOverride, resolveProviderConfig } from './config.js';
import { liveClientCount, subscribeEvents } from './core/events.js';
import { fetchGitHubRepoSnapshot } from './github/github.js';
import type { RepoCoverageSummary } from './scanner/sast/appSecurityCode.js';
import { GitHubApiError, listUserRepos, validateGitHubToken } from './github/githubApi.js';
import { runComposerAgentLoop, SYSTEM_PROMPT } from './composer/agentLoop.js';
import { AGENT_TOOL_SCHEMAS } from './composer/agentTools.js';
import { resolvePermission, type ApprovalMode, type PermissionDecision } from './composer/permissions.js';
import { resolveUserQuestion, type UserQuestionAnswer } from './composer/userQuestions.js';
import { executeComposerMessage } from './composer/service.js';
import { getGhToken } from './github/ghCli.js';
import { AuthDb } from './auth/authDb.js';
import { resolveUserGitHubAppToken } from './github/githubApp.js';
import { extractSessionToken, isAuthRequired, registerAuthRoutes } from './routes/auth.js';
import { registerGitHubAppRoutes } from './routes/githubApp.js';
import { registerIntegrationRoutes } from './routes/integrations.js';
import { isLocalAllowed, registerWorkspaceRoutes } from './routes/workspace.js';
import { registerBrowserRoutes } from './routes/browser.js';
import { registerComposerSessionRoutes } from './routes/composerSessions.js';
import { registerRulesRoutes } from './routes/rules.js';
import {
  createOriginGuardMiddleware,
  createRateLimiterMiddleware,
  createRequestIdMiddleware,
  createSecurityHeadersMiddleware,
  createStructuredLoggerMiddleware,
  isAllowedOrigin,
} from './core/middleware.js';
import { isPayloadEncryptionEnabled } from './auth/payloadCrypto.js';
import { checkAndConsumeScanQuota, getQuotaSnapshot, recordTokenUsage } from './auth/quotas.js';
import type { ProviderConfig } from './config.js';
import { executeScanPipeline, HONEST_DISCLAIMER } from './core/pipeline.js';
import { planScanLimit, resolveTenantId, RunStore } from './core/store.js';
import type { ScannedFileInput } from './types.js';
export const app = express();
app.disable('x-powered-by');
const trustProxyRaw = process.env.GATELOOM_TRUST_PROXY;
if (trustProxyRaw === '0' || trustProxyRaw === 'false') {
  app.set('trust proxy', false);
} else if (trustProxyRaw && /^\d+$/.test(trustProxyRaw)) {
  app.set('trust proxy', Number(trustProxyRaw));
} else if (process.env.GATELOOM_REQUIRE_AUTH === '1' || process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}
const store = new RunStore();
const authDb = new AuthDb();
const providerConfig = resolveProviderConfig();
function requestTenantId(req: express.Request, res: express.Response): string | null {
  const verified = authDb.verifySession(extractSessionToken(req));
  if (verified) return verified.id;
  if (isAuthRequired()) {
    res.status(401).json({ error: 'Authentication required. Sign in with GitHub.' });
    return null;
  }
  return resolveTenantId(req.header('x-gateloom-tenant'));
}
app.use(createRequestIdMiddleware());
app.use(createSecurityHeadersMiddleware());
app.use(createStructuredLoggerMiddleware());
app.use(
  cors({
    origin: (origin, callback) => {
      callback(null, isAllowedOrigin(origin));
    },
  }),
);
app.use(createOriginGuardMiddleware());
app.use(createRateLimiterMiddleware());
app.use(
  createRateLimiterMiddleware({
    limit: 30,
    match: (req) =>
      req.method === 'POST' &&
      (req.path === '/api/scans' ||
        req.path === '/api/composer' ||
        req.path === '/api/composer/stream' ||
        req.path === '/api/browser/scan'),
  }),
);
app.use(
  express.json({
    limit: '512kb',
    verify: (req, _res, buf) => {
      if ((req as express.Request).originalUrl === '/api/github-app/webhook') {
        (req as express.Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
      }
    },
  }),
);
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'gateloom',
    version: '0.95.10',
    llmMode: providerConfig.mode,
    llmModel: providerConfig.mode === 'live_llm' ? providerConfig.model : 'none (deterministic fallback)',
    ...(providerConfig.contextWindowTokens
      ? { llmContextWindowTokens: providerConfig.contextWindowTokens, llmContextWindowSource: 'server-configured' }
      : { llmContextWindowSource: 'not-reported' }),
    liveClients: liveClientCount(),
    storageBackend: store.backend(),
    payloadEncryption: isPayloadEncryptionEnabled(),
    disclaimer: HONEST_DISCLAIMER,
  });
});
app.get('/api/events', (req, res) => {
  const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : undefined;
  const verified = authDb.verifySession(extractSessionToken(req) ?? queryToken);
  if (verified) {
    subscribeEvents(res, verified.id);
    return;
  }
  if (isAuthRequired()) {
    res.status(401).json({ error: 'Authentication required for live event stream.' });
    return;
  }
  subscribeEvents(res, resolveTenantId(req.header('x-gateloom-tenant')));
});
app.get('/api/usage', (req, res) => {
  const verified = authDb.verifySession(extractSessionToken(req));
  const tenantId = verified ? verified.id : requestTenantId(req, res);
  if (!tenantId) return;
  res.json(getQuotaSnapshot(tenantId, verified?.plan ?? 'free'));
});
app.get('/api/composer/tools', (_req, res) => {
  const tools = AGENT_TOOL_SCHEMAS.map((t) => ({
    name: t.function.name,
    description: t.function.description,
    category: t.function.name.startsWith('workspace_') || t.function.name === 'git_status_diff' ? 'local' : 'gateloom',
  }));
  const rulesSummary =
    '8 universal categories: CI/CD (GH-*, CI-*), Containers (DF-*, DC-*), Kubernetes/Helm (K8S-*), IaC/Terraform (IAC-*), Serverless/Edge (SRV-*), Packages (PKG-*), Secrets/Headers (SEC-*), Governance (GOV-*). Cross-file chains: CF-001..CF-008.';
  res.json({
    count: tools.length,
    tools,
    contextMeta: {
      toolCount: tools.length,
      toolSchemaChars: JSON.stringify(AGENT_TOOL_SCHEMAS).length,
      systemPromptChars: SYSTEM_PROMPT.length,
      categoryCount: 8,
      rulesChars: rulesSummary.length,
    },
  });
});
app.post('/api/github/validate', async (req, res) => {
  try {
    const token = String((req.body as { token?: unknown })?.token ?? '');
    const user = await validateGitHubToken(token);
    res.json({ ok: true, user });
  } catch (err) {
    const status = err instanceof GitHubApiError ? (err.status ?? 400) : 500;
    res.status(status).json({ error: err instanceof Error ? err.message : 'GitHub validation failed' });
  }
});
app.get('/api/github/repos', async (req, res) => {
  try {
    const token = String(req.header('x-gateloom-github-token') ?? '');
    const repos = await listUserRepos(token);
    res.json({ repos });
  } catch (err) {
    const status = err instanceof GitHubApiError ? (err.status ?? 400) : 500;
    res.status(status).json({ error: err instanceof Error ? err.message : 'GitHub repo list failed' });
  }
});
app.get('/api/scans', (req, res) => {
  const tenantId = requestTenantId(req, res);
  if (!tenantId) return;
  res.json(store.list(tenantId));
});
app.get('/api/overview/stats', (req, res) => {
  const tenantId = requestTenantId(req, res);
  if (!tenantId) return;
  const list = store.list(tenantId);
  const now = new Date();
  const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const thisMonthScans = list.filter((s) => s.createdAt.startsWith(monthPrefix));
  const totalFindings = list.reduce((sum, s) => sum + s.summary.totalFindings, 0);
  const totalFixed = list.reduce((sum, s) => sum + s.summary.fixedVerified, 0);
  const totalChains = list.reduce((sum, s) => sum + s.summary.crossFileChains, 0);
  const totalManual = list.reduce((sum, s) => sum + s.summary.manualReview, 0);
  const monthFindings = thisMonthScans.reduce((sum, s) => sum + s.summary.totalFindings, 0);
  const monthFixed = thisMonthScans.reduce((sum, s) => sum + s.summary.fixedVerified, 0);
  const storageBytes = store.storageBytes();
  const trend = list
    .slice(0, 14)
    .reverse()
    .map((s) => ({
      id: s.id,
      label: s.sourceRef.replace(/^https:\/\/github\.com\//, '').replace(/^local:/, ''),
      createdAt: s.createdAt,
      findings: s.summary.totalFindings,
      fixed: s.summary.fixedVerified,
      chains: s.summary.crossFileChains,
    }));
  res.json({
    totalScans: list.length,
    thisMonthScans: thisMonthScans.length,
    totalFindings,
    totalFixed,
    totalChains,
    totalManual,
    monthFindings,
    monthFixed,
    storageBytes,
    storageBackend: store.backend(),
    maxStoredScans: 30,
    mcp: {
      enabled: true,
      endpoint: '/mcp',
      auth: process.env.GATELOOM_MCP_TOKEN ? 'bearer-required' : 'open',
    },
    trend,
  });
});
app.delete('/api/scans', (req, res) => {
  const tenantId = requestTenantId(req, res);
  if (!tenantId) return;
  const removed = store.clear(tenantId);
  authDb.logEvent('scans_cleared', tenantId === 'default' ? null : tenantId, String(res.locals.requestId ?? ''));
  res.json({ ok: true, removed });
});
app.delete('/api/scans/:id', (req, res) => {
  const tenantId = requestTenantId(req, res);
  if (!tenantId) return;
  const removed = store.remove(req.params.id, tenantId);
  if (!removed) {
    res.status(404).json({ error: 'Scan run not found' });
    return;
  }
  authDb.logEvent('scan_deleted', tenantId === 'default' ? null : tenantId, String(res.locals.requestId ?? ''));
  res.json({ ok: true, removed: 1 });
});
registerAuthRoutes(app, authDb, store);
registerGitHubAppRoutes(app, authDb);
registerIntegrationRoutes(app, authDb, providerConfig);
registerWorkspaceRoutes(app);
registerBrowserRoutes(app, authDb);
registerComposerSessionRoutes(app, requestTenantId);
registerRulesRoutes(app);
app.post('/api/composer/permission', (req, res) => {
  const body = (req.body ?? {}) as { id?: unknown; decision?: unknown };
  const id = typeof body.id === 'string' ? body.id.trim() : '';
  const decision = body.decision;
  if (!id || (decision !== 'allow' && decision !== 'always' && decision !== 'deny' && decision !== 'full')) {
    res.status(400).json({ error: 'Provide id and decision ("allow" | "always" | "deny" | "full").' });
    return;
  }
  const ok = resolvePermission(id, decision as PermissionDecision);
  if (!ok) {
    res.status(404).json({ error: 'Permission request not found or already resolved.' });
    return;
  }
  res.json({ ok: true, id, decision });
});
app.post('/api/composer/question', (req, res) => {
  const body = (req.body ?? {}) as {
    id?: unknown;
    selected?: unknown;
    custom?: unknown;
    skipped?: unknown;
  };
  const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (!id) {
    res.status(400).json({ error: 'Provide question id.' });
    return;
  }
  const answer: UserQuestionAnswer = {
    selected: Array.isArray(body.selected) ? body.selected.map((x) => String(x)).filter(Boolean) : undefined,
    custom: typeof body.custom === 'string' && body.custom.trim() ? body.custom.trim() : undefined,
    skipped: Boolean(body.skipped),
  };
  if (!resolveUserQuestion(id, answer)) {
    res.status(404).json({ error: 'Question request not found or already answered.' });
    return;
  }
  res.json({ ok: true, id });
});
app.post('/api/composer/stream', async (req, res) => {
  const body = (req.body ?? {}) as {
    message?: unknown;
    githubToken?: unknown;
    llm?: unknown;
    sessionId?: unknown;
    history?: unknown;
    workspaceContext?: unknown;
    approvalMode?: unknown;
  };
  const message = String(body.message ?? '').trim();
  if (!message) {
    res.status(400).json({ error: 'Composer message is empty.' });
    return;
  }
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  const sendEvent = (event: string, data: unknown) => {
    if (res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };
  const approvalMode: ApprovalMode =
    body.approvalMode === 'ask' || body.approvalMode === 'auto' || body.approvalMode === 'full'
      ? body.approvalMode
      : 'auto';
  const controller = new AbortController();
  res.on('close', () => controller.abort());
  const cfg = buildProviderConfigOverride(providerConfig, body.llm);
  const sessionId = typeof body.sessionId === 'string' && body.sessionId ? body.sessionId : undefined;
  const verifiedUser = authDb.verifySession(extractSessionToken(req));
  const rawCtx = body.workspaceContext && typeof body.workspaceContext === 'object' ? (body.workspaceContext as Record<string, unknown>) : null;
  const linkedRepoHint = typeof rawCtx?.linkedRepo === 'string' ? rawCtx.linkedRepo.trim() : undefined;
  const explicitToken = typeof body.githubToken === 'string' && body.githubToken ? body.githubToken : undefined;
  const githubToken =
    explicitToken ??
    (verifiedUser
      ? await resolveUserGitHubAppToken(authDb.listGitHubInstallations(verifiedUser.id), linkedRepoHint || message)
      : undefined);
  const localPathsAllowed = isLocalAllowed();
  const history = Array.isArray(body.history)
    ? body.history.filter(
        (h): h is { role: 'user' | 'assistant'; content: string } =>
          Boolean(h) &&
          ((h as { role?: string }).role === 'user' || (h as { role?: string }).role === 'assistant') &&
          typeof (h as { content?: unknown }).content === 'string'
      )
    : [];
  const workspaceContext = rawCtx
    ? {
        mode: rawCtx.mode === 'local' ? ('local' as const) : ('github' as const),
        ...(typeof rawCtx.localPath === 'string' && rawCtx.localPath.trim() ? { localPath: rawCtx.localPath.trim() } : {}),
        ...(typeof rawCtx.linkedRepo === 'string' && rawCtx.linkedRepo.trim() ? { linkedRepo: rawCtx.linkedRepo.trim() } : {}),
        ...(typeof rawCtx.branch === 'string' && rawCtx.branch.trim() ? { branch: rawCtx.branch.trim() } : {}),
        ...(typeof rawCtx.dirty === 'boolean' ? { dirty: rawCtx.dirty } : {}),
      }
    : undefined;
  try {
    if (cfg.mode === 'live_llm') {
      const verifiedForTools = authDb.verifySession(extractSessionToken(req));
      const githubInstallationId = verifiedForTools
        ? authDb.listGitHubInstallations(verifiedForTools.id)[0]?.installationId
        : undefined;
      let llmErr: { status?: number; model: string; detail: string } | null = null;
      const agent = await runComposerAgentLoop(message, {
        store,
        providerConfig: cfg,
        sessionId,
        githubToken,
        githubInstallationId,
        tenantId: verifiedForTools?.id ?? resolveTenantId(req.header('x-gateloom-tenant')),
        localPathsAllowed,
        workspaceContext,
        history,
        requirePermissions: approvalMode !== 'full',
        approvalMode,
        signal: controller.signal,
        onEvent: (ev) => sendEvent(ev.type, ev),
        onError: (err) => {
          llmErr = err;
        },
      });
      if (agent) {
        const verifiedStreamUser = authDb.verifySession(extractSessionToken(req));
        const totalTok = (agent.usage?.promptTokens ?? 0) + (agent.usage?.completionTokens ?? 0);
        if (totalTok > 0) recordTokenUsage(verifiedStreamUser?.id ?? resolveTenantId(req.header('x-gateloom-tenant')), totalTok);
        sendEvent('done', {
          ok: true,
          agentId: agent.agentId,
          ...(agent.parentAgentId ? { parentAgentId: agent.parentAgentId } : {}),
          reply: agent.reply,
          reasoning: agent.reasoning,
          toolCalls: agent.toolCalls,
          usage: agent.usage,
          intent: { kind: agent.scan ? 'scan_repo' : 'agent', via: 'llm' },
        });
        res.end();
        return;
      }
      if (llmErr) {
        const e = llmErr as { status?: number; model: string; detail: string };
        const code = e.status ? `HTTP ${e.status} · ` : '';
        const errText = `LLM request failed (${code}model \`${e.model}\`): ${e.detail}`;
        sendEvent('error', { error: errText });
        res.end();
        return;
      }
    }
    const fallbackUser = authDb.verifySession(extractSessionToken(req));
    const fallbackTenantId = fallbackUser?.id ?? resolveTenantId(req.header('x-gateloom-tenant'));
    const fallback = await executeComposerMessage(
      message,
      {
        store,
        providerConfig: cfg,
        sessionId,
        tenantId: fallbackTenantId,
        maxRuns: planScanLimit(fallbackUser?.plan),
      },
      { githubToken, localPathsAllowed }
    );
    if (fallback.scan) sendEvent('scan', { scan: fallback.scan });
    sendEvent('text', { delta: fallback.reply });
    sendEvent('done', {
      ok: true,
      reply: fallback.reply,
      intent: fallback.intent,
      toolCalls: fallback.toolCalls,
      downloadUrl: fallback.downloadUrl,
    });
    res.end();
  } catch (err) {
    sendEvent('error', { error: err instanceof Error ? err.message : 'Composer stream failed' });
    res.end();
  }
});
app.post('/api/composer', async (req, res) => {
  try {
    const body = (req.body ?? {}) as { message?: unknown; githubToken?: unknown; llm?: unknown; sessionId?: unknown };
    const message = String(body.message ?? '').trim();
    if (!message) {
      res.status(400).json({ error: 'Composer message is empty.' });
      return;
    }
    const verifiedUser = authDb.verifySession(extractSessionToken(req));
    const explicitToken = typeof body.githubToken === 'string' && body.githubToken ? body.githubToken : undefined;
    const effectiveGithubToken =
      explicitToken ??
      (verifiedUser
        ? await resolveUserGitHubAppToken(authDb.listGitHubInstallations(verifiedUser.id), message)
        : undefined);
    const composerTenantId = verifiedUser?.id ?? requestTenantId(req, res);
    if (!composerTenantId) return;
    const result = await executeComposerMessage(
      message,
      {
        store,
        providerConfig: buildProviderConfigOverride(providerConfig, body.llm),
        sessionId: typeof body.sessionId === 'string' && body.sessionId ? body.sessionId : undefined,
        tenantId: composerTenantId,
        maxRuns: planScanLimit(verifiedUser?.plan),
      },
      {
        githubToken: effectiveGithubToken,
        localPathsAllowed: isLocalAllowed(),
      }
    );
    res.json({
      ...result,
      sessionId: result.scan?.sessionId ?? (typeof body.sessionId === 'string' ? body.sessionId : undefined),
      conversationId: result.scan?.conversationId ?? (typeof body.sessionId === 'string' ? body.sessionId : undefined),
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Composer request failed' });
  }
});
app.post('/api/scans', async (req, res) => {
  try {
    const body = req.body as {
      repoUrl?: string;
      files?: ScannedFileInput[];
      localPath?: string;
      githubToken?: string;
      sessionId?: string;
      useGhCli?: boolean;
      llm?: unknown;
    };
    let sourceType: 'local' | 'paste' | 'github' = 'paste';
    let sourceRef = 'pasted-configs';
    let inputs: ScannedFileInput[] = [];
    let coverage: RepoCoverageSummary | undefined;
    if (body.repoUrl) {
      sourceType = 'github';
      sourceRef = body.repoUrl.trim();
      let effectiveToken = body.githubToken;
      if (body.useGhCli && isLocalAllowed()) {
        effectiveToken = getGhToken() ?? effectiveToken;
        if (!effectiveToken) {
          res.status(400).json({ error: 'Native gh scan requested but `gh` has no usable token. Run `gh auth login` on your machine, or use the GateLoom GitHub App.' });
          return;
        }
      }
      if (!effectiveToken) {
        const verifiedScanUser = authDb.verifySession(extractSessionToken(req));
        if (verifiedScanUser) {
          effectiveToken = await resolveUserGitHubAppToken(
            authDb.listGitHubInstallations(verifiedScanUser.id),
            sourceRef,
          );
        }
      }
      const snapshot = await fetchGitHubRepoSnapshot(sourceRef, effectiveToken);
      inputs = snapshot.files;
      coverage = snapshot.coverage;
    } else if (typeof body.localPath === 'string' && body.localPath.trim().length > 0) {
      if (!isLocalAllowed()) {
        res.status(403).json({
          error:
            'Local-path scanning is disabled on this server. It is enabled only when the server runs on your own machine with GATELOOM_ALLOW_LOCAL_PATHS=1 (local dev / CLI). On a hosted server, use a GitHub URL or paste files.',
        });
        return;
      }
      sourceType = 'paste';
      sourceRef = `local:${body.localPath.trim()}`;
      inputs = await collectConfigFiles(body.localPath.trim());
    } else if (Array.isArray(body.files) && body.files.length > 0) {
      sourceType = 'paste';
      sourceRef = body.files.map((f) => f.path).join(', ');
      inputs = body.files
        .filter((f) => typeof f.path === 'string' && typeof f.content === 'string' && f.content.trim().length > 0)
        .slice(0, 6);
      if (inputs.length === 0) {
        res.status(400).json({ error: 'Provide at least one non-empty configuration file.' });
        return;
      }
    } else {
      res.status(400).json({ error: 'Provide repoUrl, localPath, or files[].' });
      return;
    }
    const verifiedUser = authDb.verifySession(extractSessionToken(req));
    const tenantId = verifiedUser ? verifiedUser.id : requestTenantId(req, res);
    if (!tenantId) return;
    const quota = checkAndConsumeScanQuota(tenantId, verifiedUser?.plan ?? 'free');
    if (!quota.allowed) {
      res.status(429).json({
        error: `Monthly scan quota reached (${quota.snapshot.scansUsed}/${quota.snapshot.scansLimit} on ${quota.snapshot.plan} plan).`,
        quota: quota.snapshot,
      });
      return;
    }
    const run = await executeScanPipeline(sourceType, sourceRef, inputs, buildProviderConfigOverride(providerConfig, body.llm), {
      sessionId: body.sessionId,
      coverage,
    });
    store.save(run, tenantId, planScanLimit(verifiedUser?.plan));
    authDb.logEvent('scan', tenantId === 'default' ? null : tenantId, String(res.locals.requestId ?? ''));
    res.status(201).json(run);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Scan failed';
    res.status(400).json({ error: message });
  }
});
app.get('/api/scans/:id', (req, res) => {
  const tenantId = requestTenantId(req, res);
  if (!tenantId) return;
  const run = store.get(req.params.id, tenantId);
  if (!run) {
    res.status(404).json({ error: 'Scan run not found' });
    return;
  }
  res.json(run);
});
app.get('/api/scans/:id/diff', (req, res) => {
  const tenantId = requestTenantId(req, res);
  if (!tenantId) return;
  const run = store.get(req.params.id, tenantId);
  if (!run) {
    res.status(404).json({ error: 'Scan run not found' });
    return;
  }
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="gateloom-${run.id}.diff"`);
  res.send(run.combinedDiff || '# No auto-applied verified patches for this scan.\n');
});
app.get('/api/scans/:id/audit', (req, res) => {
  const tenantId = requestTenantId(req, res);
  if (!tenantId) return;
  const run = store.get(req.params.id, tenantId);
  if (!run) {
    res.status(404).json({ error: 'Scan run not found' });
    return;
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="gateloom-${run.id}-audit.json"`);
  res.json({
    runId: run.id,
    sourceType: run.sourceType,
    sourceRef: run.sourceRef,
    llmMode: run.llmMode,
    auditChainValid: run.auditChainValid,
    summary: run.summary,
    auditTrail: run.auditTrail,
  });
});
// Serve built React frontend in production single-container or desktop mode
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDist = path.resolve(process.env.GATELOOM_STATIC_DIR || path.join(__dirname, '../../../web/dist'));
const siteDist = path.resolve(process.env.GATELOOM_SITE_DIR || path.join(__dirname, '../../../site/dist'));
const serveSite = process.env.GATELOOM_SERVE_SITE === '1' && fs.existsSync(siteDist);
const SITE_PAGE_ROUTES = new Set([
  '/',
  '/architecture',
  '/features',
  '/faq',
  '/docs',
  '/pricing',
  '/download',
  '/roadmap',
  '/about',
]);

if (serveSite) {
  app.use(
    express.static(siteDist, {
      index: false,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        } else if (filePath.includes(`${path.sep}site-assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    })
  );
}

if (fs.existsSync(webDist)) {
  app.use(
    express.static(webDist, {
      index: serveSite ? false : 'index.html',
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    })
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    // Never SPA-fallback missing hashed JS/CSS assets to index.html (avoids MIME-type errors).
    if (req.path.startsWith('/assets/') || req.path.startsWith('/site-assets/')) {
      res.status(404).type('text/plain').send('Asset not found');
      return;
    }
    const sendHtmlNoCache = (htmlPath: string) => {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      res.sendFile(htmlPath);
    };
    if (serveSite) {
      if (req.path === '/' && req.query.auth === 'login') {
        res.redirect(302, '/app?auth=login');
        return;
      }
      if (req.path === '/app' || req.path.startsWith('/app/')) {
        sendHtmlNoCache(path.join(webDist, 'index.html'));
        return;
      }
      if (SITE_PAGE_ROUTES.has(req.path.replace(/\/+$/, '') || '/')) {
        sendHtmlNoCache(path.join(siteDist, 'index.html'));
        return;
      }
      sendHtmlNoCache(path.join(siteDist, 'index.html'));
      return;
    }
    sendHtmlNoCache(path.join(webDist, 'index.html'));
  });
}
