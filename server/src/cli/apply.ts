import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ScanRun } from '../types.js';

export interface ApplyFileResult {
  path: string;
  status: 'applied' | 'skipped_missing' | 'skipped_changed' | 'skipped_no_patch' | 'restored' | 'no_backup';
  detail: string;
}

function sha256(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function safeJoin(root: string, rel: string): string | null {
  const resolvedRoot = path.resolve(root);
  const target = path.resolve(resolvedRoot, rel);
  if (target !== resolvedRoot && !target.startsWith(resolvedRoot + path.sep)) return null;
  return target;
}

function backupDir(root: string, scanId: string): string {
  return path.join(path.resolve(root), '.gateloom-backup', scanId);
}

/**
 * Applies a scan's verified patches to a local workspace.
 * Safety: a file is only overwritten when its current content still hashes
 * exactly to the content that was scanned (nobody edited it since), the target
 * path stays inside the workspace root, and the original is backed up first
 * under `.gateloom-backup/<scanId>/` so `undo` can restore it.
 */
export function applyPatchesToWorkspace(run: ScanRun, root: string): ApplyFileResult[] {
  const results: ApplyFileResult[] = [];
  for (const file of run.files) {
    const target = safeJoin(root, file.path);
    if (!target) {
      results.push({ path: file.path, status: 'skipped_changed', detail: 'path escapes workspace root' });
      continue;
    }
    if (!file.patchedContent || file.patchedContent === file.content) {
      results.push({ path: file.path, status: 'skipped_no_patch', detail: 'no verified patch for this file' });
      continue;
    }
    if (!fs.existsSync(target)) {
      results.push({ path: file.path, status: 'skipped_missing', detail: 'file no longer exists in workspace' });
      continue;
    }
    const current = fs.readFileSync(target, 'utf8');
    if (sha256(current) !== sha256(file.content)) {
      results.push({ path: file.path, status: 'skipped_changed', detail: 'file changed since scan — refusing to overwrite' });
      continue;
    }
    const backupPath = safeJoin(backupDir(root, run.id), file.path);
    if (backupPath) {
      fs.mkdirSync(path.dirname(backupPath), { recursive: true });
      fs.writeFileSync(backupPath, current, 'utf8');
    }
    fs.writeFileSync(target, file.patchedContent, 'utf8');
    results.push({ path: file.path, status: 'applied', detail: 'verified patch applied (original backed up)' });
  }
  return results;
}

/** Restores originals from the `.gateloom-backup/<scanId>/` backups written by apply. */
export function undoAppliedPatches(run: ScanRun, root: string): ApplyFileResult[] {
  const results: ApplyFileResult[] = [];
  for (const file of run.files) {
    const target = safeJoin(root, file.path);
    const backup = target ? safeJoin(backupDir(root, run.id), file.path) : null;
    if (!target || !backup || !fs.existsSync(backup)) {
      results.push({ path: file.path, status: 'no_backup', detail: 'no backup found for this file' });
      continue;
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(backup, target);
    results.push({ path: file.path, status: 'restored', detail: 'original restored from backup' });
  }
  return results;
}

export function formatApplyResults(results: ApplyFileResult[]): string {
  return results.map((r) => `${r.status.padEnd(18)} ${r.path} — ${r.detail}`).join('\n');
}
