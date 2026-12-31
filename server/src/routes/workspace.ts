import type { Express } from 'express';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { getGhStatus } from '../github/ghCli.js';
import { WorkspaceRegistry } from '../core/workspaceRegistry.js';
import { guessMimeType, isBinaryPreviewExt, looksBinaryBuffer, MAX_PREVIEW_BINARY_BYTES, MAX_PREVIEW_TEXT_BYTES } from '../core/fileMime.js';

/** Extracts `owner/repo` from HTTPS or SSH GitHub remote URLs. */
export function parseGitHubSlug(remoteUrl: string): string | null {
  const s = remoteUrl.trim();
  const https = s.match(/^https?:\/\/github\.com\/([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i);
  if (https) return `${https[1]}/${https[2]}`;
  const ssh = s.match(/^git@github\.com:([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i);
  if (ssh) return `${ssh[1]}/${ssh[2]}`;
  return null;
}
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
/** Single source of truth: local disk tools are strictly disabled whenever SaaS auth is enabled. */
export function isLocalAllowed(): boolean {
  return process.env.GATELOOM_ALLOW_LOCAL_PATHS === '1' && process.env.GATELOOM_REQUIRE_AUTH !== '1';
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
      defaultRoot: undefined,
      projects: isLocalAllowed() ? workspaceRegistry.list() : [],
    });
  });
  app.get('/api/workspace/git-remote', (req, res) => {
    if (!isLocalAllowed()) {
      res.status(403).json({ error: 'Local workspaces disabled. Start with GATELOOM_ALLOW_LOCAL_PATHS=1.' });
      return;
    }
    const rawRoot = typeof req.query.root === 'string' ? req.query.root.trim() : '';
    if (!rawRoot) {
      res.status(400).json({ error: 'Missing root query parameter.' });
      return;
    }
    const root = path.resolve(rawRoot);
    if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
      res.status(404).json({ error: 'Directory not found.' });
      return;
    }
    try {
      const remoteUrl = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: root, encoding: 'utf8' }).trim();
      let branch = '';
      try {
        branch = execFileSync('git', ['branch', '--show-current'], { cwd: root, encoding: 'utf8' }).trim();
      } catch {
        branch = '';
      }
      let dirty = false;
      try {
        dirty = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim().length > 0;
      } catch {
        dirty = false;
      }
      const githubSlug = parseGitHubSlug(remoteUrl);
      const gh = isLocalAllowed() ? getGhStatus() : null;
      const ghLogin = gh && gh.authenticated && gh.login ? gh.login : null;
      const owner = githubSlug ? githubSlug.split('/')[0] : null;
      const accountMatches = ghLogin && owner ? ghLogin.toLowerCase() === owner.toLowerCase() : null;
      res.json({
        isGit: true,
        root,
        remoteUrl,
        githubSlug,
        branch: branch || null,
        dirty,
        ghLogin,
        accountMatches,
      });
    } catch {
      res.json({ isGit: false, root, remoteUrl: null, githubSlug: null, branch: null, dirty: false, ghLogin: null, accountMatches: null });
    }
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
    const mimeType = guessMimeType(resolved.full);
    const extBinary = isBinaryPreviewExt(resolved.full);
    const maxBytes = extBinary ? MAX_PREVIEW_BINARY_BYTES : MAX_PREVIEW_TEXT_BYTES;
    if (stat.size > maxBytes) {
      res.status(413).json({ error: `File exceeds ${Math.round(maxBytes / 1024)} KB preview limit.` });
      return;
    }
    const buf = fs.readFileSync(resolved.full);
    const binary = extBinary || looksBinaryBuffer(buf);
    const content = binary ? buf.toString('base64') : buf.toString('utf8');
    res.json({
      root: resolved.root,
      path: resolved.rel,
      size: stat.size,
      lines: binary ? 0 : content.split(/\r?\n/).length,
      content,
      encoding: binary ? 'base64' : 'utf8',
      mimeType,
      binary,
    });
  });
}
