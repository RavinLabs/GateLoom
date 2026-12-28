import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectConfigFiles } from './cli/collect.js';
import { resolveProviderConfig } from './config.js';
import { DEMO_PRESETS } from './demos.js';
import { fetchGitHubConfigs } from './github.js';
import { GitHubApiError, listUserRepos, validateGitHubToken } from './githubApi.js';
import { executeScanPipeline, HONEST_DISCLAIMER } from './pipeline.js';
import { RunStore } from './store.js';
import type { ScannedFileInput } from './types.js';

export const app = express();
const store = new RunStore();
const providerConfig = resolveProviderConfig();

app.use(cors());
app.use(express.json({ limit: '512kb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'gateloom',
    version: '0.1.0',
    llmMode: providerConfig.mode,
    llmModel: providerConfig.mode === 'live_llm' ? providerConfig.model : 'none (deterministic fallback)',
    disclaimer: HONEST_DISCLAIMER,
  });
});

app.get('/api/demos', (_req, res) => {
  res.json(
    DEMO_PRESETS.map((d) => ({
      id: d.id,
      name: d.name,
      tagline: d.tagline,
      fileCount: d.files.length,
      files: d.files.map((f) => ({ path: f.path, kind: f.kind })),
    }))
  );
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

app.get('/api/scans', (_req, res) => {
  res.json(store.list());
});

app.post('/api/scans', async (req, res) => {
  try {
    const body = req.body as {
      demoId?: string;
      repoUrl?: string;
      files?: ScannedFileInput[];
      localPath?: string;
      githubToken?: string;
    };

    let sourceType: 'demo' | 'paste' | 'github' = 'paste';
    let sourceRef = 'pasted-configs';
    let inputs: ScannedFileInput[] = [];

    if (body.demoId) {
      const preset = DEMO_PRESETS.find((d) => d.id === body.demoId);
      if (!preset) {
        res.status(404).json({ error: `Unknown demo preset: ${body.demoId}` });
        return;
      }
      sourceType = 'demo';
      sourceRef = preset.id;
      inputs = preset.files;
    } else if (body.repoUrl) {
      sourceType = 'github';
      sourceRef = body.repoUrl.trim();
      inputs = await fetchGitHubConfigs(sourceRef, body.githubToken);
    } else if (typeof body.localPath === 'string' && body.localPath.trim().length > 0) {
      if (process.env.GATELOOM_ALLOW_LOCAL_PATHS !== '1') {
        res.status(403).json({
          error:
            'Local-path scanning is disabled on this server. It is enabled only when the server runs on your own machine with GATELOOM_ALLOW_LOCAL_PATHS=1 (local dev / CLI). On the hosted demo, use a GitHub URL or paste files.',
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
      res.status(400).json({ error: 'Provide demoId, repoUrl, or files[].' });
      return;
    }

    const run = await executeScanPipeline(sourceType, sourceRef, inputs, providerConfig);
    store.save(run);
    res.status(201).json(run);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Scan failed';
    res.status(400).json({ error: message });
  }
});

app.get('/api/scans/:id', (req, res) => {
  const run = store.get(req.params.id);
  if (!run) {
    res.status(404).json({ error: 'Scan run not found' });
    return;
  }
  res.json(run);
});

app.get('/api/scans/:id/diff', (req, res) => {
  const run = store.get(req.params.id);
  if (!run) {
    res.status(404).json({ error: 'Scan run not found' });
    return;
  }
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="gateloom-${run.id}.diff"`);
  res.send(run.combinedDiff || '# No auto-applied verified patches for this scan.\n');
});

app.get('/api/scans/:id/audit', (req, res) => {
  const run = store.get(req.params.id);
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

// Serve built React frontend in production single-container mode
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDist = path.resolve(__dirname, '../../../web/dist');
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.sendFile(path.join(webDist, 'index.html'));
  });
}
