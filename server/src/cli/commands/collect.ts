import fs from 'node:fs/promises';
import path from 'node:path';
import type { ScannedFileInput } from '../../types.js';
import { classifyFileKind, isScannableConfigPath } from '../../scanner/categories.js';

const MAX_FILES = 20;
const MAX_FILE_BYTES = 80_000;
const MAX_DEPTH = 4;
const MAX_SAST_FILES = 300;
const MAX_SAST_FILE_BYTES = 200_000;
const MAX_SAST_DEPTH = 10;
const SAST_EXT_RE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|py|go|java|rs|c|cc|cpp|cxx|h|hpp)$/i;
const SAST_SKIP_FILE_RE = /(\.d\.ts$|\.min\.js$|\.(test|spec)\.(ts|tsx|js|jsx|mjs|cjs)$|(^|\/)\.env(\.|$)|\.(pem|key|p12|pfx)$)/i;
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'vendor', 'coverage']);

async function walkSast(dir: string, root: string, depth: number, out: string[]): Promise<void> {
  if (depth > MAX_SAST_DEPTH || out.length >= MAX_SAST_FILES) return;
  const entries = await fs.readdir(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (out.length >= MAX_SAST_FILES) return;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) await walkSast(full, root, depth + 1, out);
    } else if (entry.isFile()) {
      const rel = path.relative(root, full).split(path.sep).join('/');
      if (SAST_EXT_RE.test(rel) && !SAST_SKIP_FILE_RE.test(rel)) {
        out.push(full);
      }
    }
  }
}

/**
 * Recursively collects JS/TS source files for AST taint SAST (`gateloom sast`),
 * skipping build outputs, dependencies, declaration/test files, and secret paths.
 */
export async function collectSastSourceFiles(target: string): Promise<ScannedFileInput[]> {
  const abs = path.resolve(target);
  const stat = await fs.stat(abs).catch(() => null);
  if (!stat) {
    throw new Error(`Path not found: ${target}`);
  }
  if (stat.isFile()) {
    const content = await fs.readFile(abs, 'utf8');
    if (content.length > MAX_SAST_FILE_BYTES) throw new Error(`File exceeds ${MAX_SAST_FILE_BYTES} bytes: ${target}`);
    const base = path.basename(abs);
    return [{ path: base, content, kind: classifyFileKind(base) ?? undefined }];
  }
  const found: string[] = [];
  await walkSast(abs, abs, 0, found);
  const files: ScannedFileInput[] = [];
  for (const full of found) {
    const content = await fs.readFile(full, 'utf8');
    if (content.length > MAX_SAST_FILE_BYTES) continue;
    const rel = path.relative(abs, full).split(path.sep).join('/');
    files.push({ path: rel, content, kind: classifyFileKind(rel) ?? undefined });
  }
  if (files.length === 0) {
    throw new Error(`No JS/TS source files found for AST SAST under: ${target}`);
  }
  return files;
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
      const rel = path.relative(root, full).split(path.sep).join('/');
      if (isScannableConfigPath(rel)) {
        out.push(full);
      }
    }
  }
}

/**
 * Collects scannable configuration files across all 8 GateLoom categories
 * (CI/CD, Docker/Compose, Kubernetes/Helm, IaC/Terraform, Serverless, Supply Chain,
 * Secrets & Headers, Governance) from a local directory or single file.
 */
export async function collectConfigFiles(target: string): Promise<ScannedFileInput[]> {
  const abs = path.resolve(target);
  const stat = await fs.stat(abs).catch(() => null);
  if (!stat) {
    throw new Error(`Path not found: ${target}`);
  }
  if (stat.isFile()) {
    const content = await fs.readFile(abs, 'utf8');
    if (content.length > MAX_FILE_BYTES) throw new Error(`File exceeds ${MAX_FILE_BYTES} bytes: ${target}`);
    const base = path.basename(abs);
    return [{ path: base, content, kind: classifyFileKind(base) ?? undefined }];
  }
  const found: string[] = [];
  await walk(abs, abs, 0, found);
  const files: ScannedFileInput[] = [];
  for (const full of found) {
    const content = await fs.readFile(full, 'utf8');
    if (content.length > MAX_FILE_BYTES) continue;
    const rel = path.relative(abs, full).split(path.sep).join('/');
    files.push({ path: rel, content, kind: classifyFileKind(rel) ?? undefined });
  }
  if (files.length === 0) {
    throw new Error(
      'No scannable configuration files found (CI/CD, Docker, Kubernetes, Terraform/IaC, Serverless, package manifests, or security configs) under: ' + target
    );
  }
  return files;
}
