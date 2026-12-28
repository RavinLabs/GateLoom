import fs from 'node:fs/promises';
import path from 'node:path';
import type { ScannedFileInput } from '../types.js';

const MAX_FILES = 6;
const MAX_FILE_BYTES = 80_000;
const MAX_DEPTH = 4;
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'vendor']);

function isWorkflowPath(rel: string): boolean {
  const lower = rel.toLowerCase().replace(/\\/g, '/');
  return lower.startsWith('.github/workflows/') && (lower.endsWith('.yml') || lower.endsWith('.yaml'));
}

function isDockerfileName(name: string): boolean {
  const lower = name.toLowerCase();
  return lower === 'dockerfile' || lower.endsWith('.dockerfile');
}

function isComposeName(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.includes('compose') && (lower.endsWith('.yml') || lower.endsWith('.yaml'));
}

async function walk(dir: string, root: string, depth: number, out: string[]): Promise<void> {
  if (depth > MAX_DEPTH || out.length >= MAX_FILES) return;
  const entries = await fs.readdir(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (out.length >= MAX_FILES) return;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) await walk(full, root, depth + 1, out);
    } else if (entry.isFile()) {
      const rel = path.relative(root, full);
      if (isWorkflowPath(rel) || isDockerfileName(entry.name) || isComposeName(entry.name)) {
        out.push(full);
      }
    }
  }
}

/**
 * Collects scannable config files (Dockerfile, compose, GitHub workflows) from a local
 * directory (or a single file) with the same caps as the GitHub fetcher.
 * Paths in the output are POSIX-style relative paths on every platform.
 */
export async function collectConfigFiles(target: string): Promise<ScannedFileInput[]> {
  const abs = path.resolve(target);
  const stat = await fs.stat(abs).catch(() => null);
  if (!stat) {
    throw new Error(`Path not found: ${target}`);
  }

  const files: ScannedFileInput[] = [];
  if (stat.isFile()) {
    const content = await fs.readFile(abs, 'utf8');
    if (content.length > MAX_FILE_BYTES) throw new Error(`File exceeds ${MAX_FILE_BYTES} bytes: ${target}`);
    return [{ path: path.basename(abs), content }];
  }

  const found: string[] = [];
  await walk(abs, abs, 0, found);
  for (const full of found) {
    const content = await fs.readFile(full, 'utf8');
    if (content.length > MAX_FILE_BYTES) continue;
    const rel = path.relative(abs, full).split(path.sep).join('/');
    files.push({ path: rel, content });
  }
  if (files.length === 0) {
    throw new Error(
      'No Dockerfile, docker-compose*.yml, or .github/workflows/*.yml found under: ' + target
    );
  }
  return files;
}
