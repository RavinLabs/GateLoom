import type { Express } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { WorkspaceRegistry } from '../workspaceRegistry.js';

const workspaceRegistry = new WorkspaceRegistry();

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'target',
  '.next',
  '__pycache__',
  '.venv',
  'coverage',
  '.cache',
]);

const SECRET_FILE_RE = /^\.env($|\.)|(\.pem|\.key|\.p12|\.pfx|^id_rsa|^id_ed25519)$/i;
const MAX_TREE_ENTRIES = 400;
const MAX_FILE_BYTES = 120_000;

export interface TreeNode {
  name: string;
  relPath: string;
  kind: 'dir' | 'file';
  size?: number;
  children?: TreeNode[];
}

function isLocalAllowed(): boolean {
  return process.env.GATELOOM_ALLOW_LOCAL_PATHS === '1';
}

function resolveInsideRoot(rootRaw: string, relRaw: string): { root: string; full: string; rel: string } | null {
  const root = path.resolve(rootRaw);
  const cleaned = relRaw.replace(/\\/g, '/').replace(/^\/+/, '');
  const full = path.resolve(root, cleaned);
  if (full !== root && !full.startsWith(root + path.sep)) return null;
  return { root, full, rel: path.relative(root, full).replace(/\\/g, '/') };
}

function walkTree(root: string, dir: string, depth: number, counter: { count: number }): TreeNode[] {
  if (depth < 0 || counter.count >= MAX_TREE_ENTRIES) return [];
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  entries.sort((a, b) => {
    if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  const nodes: TreeNode[] = [];
  for (const ent of entries) {
    if (counter.count >= MAX_TREE_ENTRIES) break;
    if (ent.isDirectory()) {
      if (IGNORED_DIRS.has(ent.name)) continue;
      counter.count += 1;
      const subDir = path.join(dir, ent.name);
      const relPath = path.relative(root, subDir).replace(/\\/g, '/');
      nodes.push({
        name: ent.name,
        relPath,
        kind: 'dir',
        children: depth > 0 ? walkTree(root, subDir, depth - 1, counter) : [],
      });
    } else if (ent.isFile()) {
      if (SECRET_FILE_RE.test(ent.name)) continue;
      counter.count += 1;
      const fullPath = path.join(dir, ent.name);
      let size: number | undefined;
      try {
        size = fs.statSync(fullPath).size;
      } catch {
        size = undefined;
      }
      nodes.push({
        name: ent.name,
        relPath: path.relative(root, fullPath).replace(/\\/g, '/'),
        kind: 'file',
        size,
      });
    }
  }
  return nodes;
}

export function registerWorkspaceRoutes(app: Express): void {
  app.get('/api/workspace/status', (_req, res) => {
    res.json({
      localEnabled: isLocalAllowed(),
      defaultRoot: isLocalAllowed() ? path.resolve(process.cwd(), '..') : undefined,
      projects: isLocalAllowed() ? workspaceRegistry.list() : [],
    });
  });

  app.get('/api/workspace/projects', (_req, res) => {
    if (!isLocalAllowed()) {
      res.status(403).json({ error: 'Local workspaces disabled. Start with GATELOOM_ALLOW_LOCAL_PATHS=1.' });
      return;
    }
    res.json({ projects: workspaceRegistry.list() });
  });

  app.post('/api/workspace/projects', (req, res) => {
    if (!isLocalAllowed()) {
      res.status(403).json({ error: 'Local workspaces disabled. Start with GATELOOM_ALLOW_LOCAL_PATHS=1.' });
      return;
    }
    try {
      const body = (req.body ?? {}) as { path?: unknown; title?: unknown };
      const project = workspaceRegistry.add(
        String(body.path ?? ''),
        typeof body.title === 'string' ? body.title : undefined
      );
      res.status(201).json({ project, projects: workspaceRegistry.list() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid workspace path' });
    }
  });

  app.delete('/api/workspace/projects/:id', (req, res) => {
    if (!isLocalAllowed()) {
      res.status(403).json({ error: 'Local workspaces disabled.' });
      return;
    }
    const removed = workspaceRegistry.remove(req.params.id);
    if (!removed) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }
    res.json({ ok: true, projects: workspaceRegistry.list() });
  });

  app.get('/api/workspace/tree', (req, res) => {
    if (!isLocalAllowed()) {
      res.status(403).json({
        error: 'Local workspace browsing is disabled. Restart the server with GATELOOM_ALLOW_LOCAL_PATHS=1 to browse local folders.',
      });
      return;
    }
    const rootRaw = String(req.query.root ?? '').trim();
    if (!rootRaw) {
      res.status(400).json({ error: 'Missing required query parameter: root' });
      return;
    }
    const root = path.resolve(rootRaw);
    if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
      res.status(404).json({ error: `Directory not found: ${root}` });
      return;
    }
    const depth = Math.max(0, Math.min(4, Number(req.query.depth ?? 3) || 3));
    const counter = { count: 0 };
    const tree = walkTree(root, root, depth, counter);
    res.json({ root, truncated: counter.count >= MAX_TREE_ENTRIES, entries: counter.count, tree });
  });

  app.get('/api/workspace/file', (req, res) => {
    if (!isLocalAllowed()) {
      res.status(403).json({
        error: 'Local file reading is disabled. Restart the server with GATELOOM_ALLOW_LOCAL_PATHS=1.',
      });
      return;
    }
    const rootRaw = String(req.query.root ?? '').trim();
    const relRaw = String(req.query.path ?? '').trim();
    if (!rootRaw || !relRaw) {
      res.status(400).json({ error: 'Missing required query parameters: root and path' });
      return;
    }
    const resolved = resolveInsideRoot(rootRaw, relRaw);
    if (!resolved) {
      res.status(400).json({ error: 'Path traversal outside workspace root is blocked.' });
      return;
    }
    const baseName = path.basename(resolved.full);
    if (SECRET_FILE_RE.test(baseName)) {
      res.status(403).json({ error: `Refusing to read potential secret file: ${baseName}` });
      return;
    }
    if (!fs.existsSync(resolved.full) || !fs.statSync(resolved.full).isFile()) {
      res.status(404).json({ error: `File not found: ${resolved.rel}` });
      return;
    }
    const stat = fs.statSync(resolved.full);
    if (stat.size > MAX_FILE_BYTES) {
      res.status(413).json({ error: `File exceeds ${MAX_FILE_BYTES} byte preview limit.` });
      return;
    }
    const content = fs.readFileSync(resolved.full, 'utf8');
    res.json({
      root: resolved.root,
      path: resolved.rel,
      size: stat.size,
      lines: content.split(/\r?\n/).length,
      content,
    });
  });
}
