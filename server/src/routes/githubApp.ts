import type { Express, Request } from 'express';
import type { AuthDb } from '../authDb.js';
import { broadcastEvent } from '../events.js';
import {
  createGitHubPullRequestFromPatches,
  fetchGitHubRepoFilePayload,
  fetchGitHubRepoTree,
  fetchInstallationAccount,
  findUserAppInstallations,
  getGitHubAppConfig,
  getInstallationAccessToken,
  isSecretRepoPath,
  listInstallationRepos,
  verifyGitHubWebhookSignature,
  type GitHubAppRepo,
} from '../githubApp.js';
import { extractSessionToken } from './auth.js';

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

async function syncUserInstallations(authDb: AuthDb, userId: string, login: string) {
  const existing = authDb.listGitHubInstallations(userId);
  if (existing.length > 0) return existing;
  const matched = await findUserAppInstallations(login);
  for (const inst of matched) {
    authDb.linkGitHubInstallation({
      installationId: inst.installationId,
      userId,
      accountLogin: inst.accountLogin,
      accountType: inst.accountType,
    });
  }
  return matched.length > 0 ? authDb.listGitHubInstallations(userId) : existing;
}

/**
 * Registers GitHub App installation, repository listing, live in-memory tree/file viewing,
 * and HMAC-verified webhook routes. Repos are never cloned to VPS disk.
 */
export function registerGitHubAppRoutes(app: Express, authDb: AuthDb): void {
  app.get('/api/github-app/status', async (req, res) => {
    const cfg = getGitHubAppConfig();
    const user = authDb.verifySession(extractSessionToken(req));
    const installations = user ? await syncUserInstallations(authDb, user.id, user.login) : [];
    const primary = installations[0];
    const manageUrl = primary
      ? `https://github.com/settings/installations/${encodeURIComponent(primary.installationId)}`
      : cfg.installUrl;
    res.json({
      configured: cfg.configured,
      slug: cfg.slug,
      installUrl: cfg.installUrl,
      manageUrl,
      installations,
    });
  });

  app.get('/api/github-app/callback', async (req, res) => {
    const installationId = typeof req.query.installation_id === 'string' ? req.query.installation_id.trim() : '';
    const user = authDb.verifySession(extractSessionToken(req));
    if (!installationId || !/^\d+$/.test(installationId)) {
      res.status(400).send('Invalid GitHub App installation_id.');
      return;
    }
    if (!user) {
      res.redirect(302, '/?auth=login');
      return;
    }
    try {
      const account = await fetchInstallationAccount(installationId);
      authDb.linkGitHubInstallation({
        installationId,
        userId: user.id,
        accountLogin: account.login,
        accountType: account.type,
      });
      authDb.logEvent(`github_app_installed:${account.login}`, user.id, String(res.locals.requestId ?? ''));
      broadcastEvent('workspace:changed', { kind: 'github_app_installed', accountLogin: account.login });
      res.redirect(302, '/?github_app=installed');
    } catch {
      res.status(502).send('Failed to link GitHub App installation.');
    }
  });

  app.delete('/api/github-app/installations/:id', (req, res) => {
    const user = authDb.verifySession(extractSessionToken(req));
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const removed = authDb.removeGitHubInstallation(user.id, req.params.id);
    if (!removed) {
      res.status(404).json({ error: 'Installation not found.' });
      return;
    }
    authDb.logEvent('github_app_unlinked', user.id, String(res.locals.requestId ?? ''));
    res.json({ ok: true, id: req.params.id });
  });

  app.get('/api/github-app/repos', async (req, res) => {
    const user = authDb.verifySession(extractSessionToken(req));
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const installations = await syncUserInstallations(authDb, user.id, user.login);
    if (installations.length === 0) {
      res.json({ repos: [] as GitHubAppRepo[], source: 'none', syncedAt: null });
      return;
    }
    const allRepos: GitHubAppRepo[] = [];
    let usedCache = false;
    let latestSyncedAt: string | null = null;
    for (const inst of installations) {
      try {
        const repos = await listInstallationRepos(inst.installationId);
        allRepos.push(...repos);
        const syncedAt = authDb.saveCachedGitHubRepos(inst.installationId, JSON.stringify(repos));
        if (!latestSyncedAt || syncedAt > latestSyncedAt) latestSyncedAt = syncedAt;
      } catch {
        // Fall back to persistent SQLite repo cache so UI never blanks during GitHub outages/limits
        const cached = authDb.getCachedGitHubRepos(inst.installationId);
        if (cached.reposJson) {
          try {
            const parsed = JSON.parse(cached.reposJson) as GitHubAppRepo[];
            if (Array.isArray(parsed)) {
              allRepos.push(...parsed);
              usedCache = true;
              if (cached.syncedAt && (!latestSyncedAt || cached.syncedAt > latestSyncedAt)) {
                latestSyncedAt = cached.syncedAt;
              }
            }
          } catch {
            // ignore corrupted cache
          }
        }
      }
    }
    res.json({
      repos: allRepos,
      source: usedCache ? 'cache' : 'live',
      syncedAt: latestSyncedAt,
      warning: usedCache ? 'Live GitHub sync temporarily unavailable — showing cached repositories.' : undefined,
    });
  });

  async function resolveTokenForRequest(req: Request): Promise<string | undefined> {
    const installationId = typeof req.query.installationId === 'string' ? req.query.installationId.trim() : '';
    const user = authDb.verifySession(extractSessionToken(req));
    if (installationId && user) {
      const owns = authDb.listGitHubInstallations(user.id).some((i) => i.installationId === installationId);
      if (owns) {
        return getInstallationAccessToken(installationId);
      }
    }
    const headerTok = String(req.header('x-gateloom-github-token') ?? '').trim();
    return headerTok || undefined;
  }

  app.get('/api/github-app/tree', async (req, res) => {
    const owner = typeof req.query.owner === 'string' ? req.query.owner.trim() : '';
    const repo = typeof req.query.repo === 'string' ? req.query.repo.trim() : '';
    const branch = typeof req.query.branch === 'string' && req.query.branch.trim() ? req.query.branch.trim() : 'main';
    if (!owner || !repo || !/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) {
      res.status(400).json({ error: 'Provide valid owner and repo query parameters.' });
      return;
    }
    try {
      const token = await resolveTokenForRequest(req);
      const tree = await fetchGitHubRepoTree(owner, repo, branch, token);
      res.json({ owner, repo, branch, tree });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to load GitHub tree.' });
    }
  });

  app.get('/api/github-app/file', async (req, res) => {
    const owner = typeof req.query.owner === 'string' ? req.query.owner.trim() : '';
    const repo = typeof req.query.repo === 'string' ? req.query.repo.trim() : '';
    const filePath = typeof req.query.path === 'string' ? req.query.path.trim() : '';
    const ref = typeof req.query.ref === 'string' && req.query.ref.trim() ? req.query.ref.trim() : 'main';
    if (!owner || !repo || !filePath) {
      res.status(400).json({ error: 'Provide owner, repo, and path query parameters.' });
      return;
    }
    if (isSecretRepoPath(filePath)) {
      res.status(403).json({ error: 'Reading secret files (.env, keys, certs) is blocked.' });
      return;
    }
    try {
      const token = await resolveTokenForRequest(req);
      const file = await fetchGitHubRepoFilePayload(owner, repo, filePath, ref, token);
      res.json({ owner, repo, path: filePath, ref, ...file });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to read GitHub file.' });
    }
  });

  app.post('/api/github-app/create-pr', async (req, res) => {
    const user = authDb.verifySession(extractSessionToken(req));
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const body = (req.body ?? {}) as {
      repoUrl?: string;
      owner?: string;
      repo?: string;
      scanId?: string;
      title?: string;
      description?: string;
      files?: Array<{ path?: string; content?: string }>;
    };
    let owner = (body.owner ?? '').trim();
    let repo = (body.repo ?? '').trim();
    if ((!owner || !repo) && body.repoUrl) {
      const m = body.repoUrl.match(/github\.com\/([^/\s]+)\/([^/\s#?]+)/i);
      if (m) {
        owner = m[1];
        repo = m[2].replace(/\.git$/i, '');
      }
    }
    const files = (body.files ?? [])
      .filter((f): f is { path: string; content: string } => typeof f.path === 'string' && f.path.trim().length > 0 && typeof f.content === 'string');
    if (!owner || !repo || files.length === 0) {
      res.status(400).json({ error: 'Provide repository (owner/repo or repoUrl) and at least one patched file.' });
      return;
    }
    try {
      const token = await resolveTokenForRequest(req);
      if (!token) {
        res.status(401).json({ error: 'Connect the GateLoom GitHub App first to open Pull Requests.' });
        return;
      }
      const slug = (body.scanId ?? Date.now().toString(36)).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12);
      const pr = await createGitHubPullRequestFromPatches({
        owner,
        repo,
        branchName: `gateloom/fix-${slug}`,
        title: body.title?.trim() || `security: apply GateLoom verified fixes (${slug})`,
        body:
          body.description?.trim() ||
          `Automated verified configuration patches generated by GateLoom (scan \`${body.scanId ?? 'manual'}\`).\n\nAll included files passed deterministic syntax and regression re-checks.`,
        files,
        token,
      });
      authDb.logEvent(`github_app_pr_created:${owner}/${repo}#${pr.number}`, user.id, String(res.locals.requestId ?? ''));
      res.json({ ok: true, ...pr });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create Pull Request.' });
    }
  });

  app.post('/api/github-app/webhook', (req, res) => {
    const cfg = getGitHubAppConfig();
    const rawReq = req as RawBodyRequest;
    const rawBody = rawReq.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}), 'utf8');
    const signature = req.header('x-hub-signature-256');
    if (process.env.GATELOOM_REQUIRE_AUTH === '1' && !cfg.webhookSecret) {
      res.status(503).json({ error: 'Webhook signature verification secret is required in SaaS mode.' });
      return;
    }
    if (cfg.webhookSecret && !verifyGitHubWebhookSignature(rawBody, signature, cfg.webhookSecret)) {
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }
    const eventName = String(req.header('x-github-event') ?? 'unknown');
    const payload = (req.body ?? {}) as {
      repository?: { full_name?: string; html_url?: string };
      installation?: { id?: number | string };
    };
    const repoSlug = payload.repository?.full_name ?? null;
    authDb.logEvent(`github_webhook:${eventName}`, null, String(res.locals.requestId ?? ''));
    broadcastEvent('workspace:changed', { kind: 'github_webhook', event: eventName, repo: repoSlug });

    // Non-blocking PR Gate (Check Run + inline annotations + sticky comment) on pull_request events
    const prPayload = payload as {
      action?: string;
      pull_request?: { number?: number; head?: { sha?: string } };
    };
    const prActions = new Set(['opened', 'synchronize', 'reopened', 'ready_for_review']);
    if (
      eventName === 'pull_request' &&
      prPayload.action &&
      prActions.has(prPayload.action) &&
      repoSlug &&
      payload.installation?.id &&
      prPayload.pull_request?.number
    ) {
      const installationId = String(payload.installation.id);
      const [owner, repo] = repoSlug.split('/');
      const prNumber = Number(prPayload.pull_request.number);
      const headSha = prPayload.pull_request.head?.sha;
      if (owner && repo && prNumber > 0) {
        void (async () => {
          try {
            const { runPullRequestGate } = await import('../githubPrGate.js');
            const token = await getInstallationAccessToken(installationId);
            const result = await runPullRequestGate({ owner, repo, prNumber, headSha, token });
            broadcastEvent('scan:saved', { id: result.scanId, sourceRef: `https://github.com/${repoSlug}`, sourceType: 'github' });
            broadcastEvent('pr_gate:completed', {
              repo: repoSlug,
              prNumber,
              scanId: result.scanId,
              conclusion: result.evaluation.conclusion,
              prIntroduced: result.evaluation.prIntroduced.length,
            });
          } catch {
            // Best-effort webhook execution never breaks HTTP 200 acknowledgement
          }
        })();
      }
    }

    // Non-blocking background rescan on push events for linked installations
    if (eventName === 'push' && repoSlug && payload.installation?.id) {
      const installationId = String(payload.installation.id);
      const repoUrl = payload.repository?.html_url || `https://github.com/${repoSlug}`;
      void (async () => {
        try {
          const { fetchGitHubRepoSnapshot } = await import('../github.js');
          const { executeScanPipeline } = await import('../pipeline.js');
          const { resolveProviderConfig } = await import('../config.js');
          const { RunStore } = await import('../store.js');
          const token = await getInstallationAccessToken(installationId);
          const snapshot = await fetchGitHubRepoSnapshot(repoUrl, token);
          const run = await executeScanPipeline('github', repoUrl, snapshot.files, resolveProviderConfig(), {
            coverage: snapshot.coverage,
          });
          new RunStore().save(run, 'default');
          broadcastEvent('scan:saved', { id: run.id, sourceRef: repoUrl, sourceType: 'github' });
        } catch {
          // Webhook background scan is best-effort and never breaks webhook 200 ack
        }
      })();
    }

    res.json({ ok: true, event: eventName, repo: repoSlug });
  });
}
