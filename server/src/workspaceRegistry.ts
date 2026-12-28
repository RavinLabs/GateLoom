import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface WorkspaceRecord {
  id: string;
  title: string;
  path: string;
  addedAt: string;
  lastOpenedAt: string;
}

export interface WorkspaceView extends WorkspaceRecord {
  available: boolean;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const REGISTRY_FILE = path.join(DATA_DIR, 'workspaces.json');

/** Checks whether a path is fully qualified without relying on cwd or current drive. */
export function isFullyQualifiedPath(raw: string, platform: NodeJS.Platform = process.platform): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (platform !== 'win32') return path.posix.isAbsolute(trimmed);
  const root = path.win32.parse(trimmed).root;
  return path.win32.isAbsolute(trimmed) && root !== '\\' && root !== '/';
}

export function defaultWorkspaceTitle(canonicalPath: string): string {
  return path.basename(canonicalPath) || path.parse(canonicalPath).root;
}

/**
 * Durable registry of saved local project workspaces (canonicalized via realpath).
 * Removing a workspace removes only its registry record — never touches files on disk.
 */
export class WorkspaceRegistry {
  private items: WorkspaceRecord[] = [];
  private filePath: string;

  constructor(filePath: string = REGISTRY_FILE) {
    this.filePath = filePath;
    this.load();
  }

  private load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
        if (Array.isArray(parsed)) this.items = parsed;
      }
    } catch {
      this.items = [];
    }
  }

  private persist() {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.items, null, 2), 'utf8');
    } catch {
      // Non-fatal in read-only demo environments
    }
  }

  list(): WorkspaceView[] {
    return this.items.map((item) => {
      let available = false;
      try {
        available = fs.existsSync(item.path) && fs.statSync(item.path).isDirectory();
      } catch {
        available = false;
      }
      return { ...item, available };
    });
  }

  add(rawPath: string, customTitle?: string): WorkspaceView {
    if (!isFullyQualifiedPath(rawPath)) {
      throw new Error(`Workspace path must be fully qualified (absolute): "${rawPath}"`);
    }
    const canonical = fs.realpathSync(rawPath.trim());
    const stat = fs.statSync(canonical);
    if (!stat.isDirectory()) {
      throw new Error(`Workspace path is not a directory: "${canonical}"`);
    }

    const now = new Date().toISOString();
    const existing = this.items.find((w) => w.path === canonical);
    if (existing) {
      existing.lastOpenedAt = now;
      if (customTitle?.trim()) existing.title = customTitle.trim();
      this.persist();
      return { ...existing, available: true };
    }

    const record: WorkspaceRecord = {
      id: crypto.randomUUID().slice(0, 8),
      title: customTitle?.trim() || defaultWorkspaceTitle(canonical),
      path: canonical,
      addedAt: now,
      lastOpenedAt: now,
    };
    this.items.unshift(record);
    this.persist();
    return { ...record, available: true };
  }

  remove(id: string): boolean {
    const before = this.items.length;
    this.items = this.items.filter((w) => w.id !== id);
    if (this.items.length === before) return false;
    this.persist();
    return true;
  }
}
