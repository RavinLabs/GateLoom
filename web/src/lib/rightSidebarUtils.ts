export type RsTab = 'start' | 'context' | 'files' | 'browser' | 'preview' | 'runs' | 'details';
import type { ScanRun } from '../api/api.ts';
export interface FileTreeGroup {
  dir: string;
  files: ScanRun['files'];
}
/** Groups scanned files by directory (root files first), preserving scan order. */
export function groupFilesByDirectory(run: ScanRun): FileTreeGroup[] {
  const groups = new Map<string, ScanRun['files']>();
  for (const file of run.files) {
    const slash = file.path.lastIndexOf('/');
    const dir = slash >= 0 ? file.path.slice(0, slash) : '.';
    const list = groups.get(dir) ?? [];
    list.push(file);
    groups.set(dir, list);
  }
  return [...groups.entries()].map(([dir, files]) => ({ dir, files }));
}
/** Finding lines per file path, for preview highlighting. */
export function findingLinesByFile(run: ScanRun): Map<string, Set<number>> {
  const map = new Map<string, Set<number>>();
  for (const f of run.findings) {
    const set = map.get(f.filePath) ?? new Set<number>();
    set.add(f.line);
    map.set(f.filePath, set);
  }
  return map;
}
/** Builds a real GitHub blob URL for a scanned file when the scan source is a repo URL. */
export function githubFileUrl(sourceRef: string, filePath: string): string | null {
  const m = sourceRef.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/?$/);
  if (!m) return null;
  return `https://github.com/${m[1]}/blob/HEAD/${filePath}`;
}
export function findingCountByFile(run: ScanRun): Map<string, number> {
  const map = new Map<string, number>();
  for (const f of run.findings) map.set(f.filePath, (map.get(f.filePath) ?? 0) + 1);
  return map;
}
