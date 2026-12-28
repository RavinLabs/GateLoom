import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
export interface TuiMessage {
  role: 'user' | 'assistant';
  text: string;
  ts: number;
}
export interface TuiSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: TuiMessage[];
}
export interface TuiSessionSummary {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messageCount: number;
}
export function tuiSessionPath(homeDir: string = os.homedir()): string {
  return path.join(homeDir, '.gateloom', 'tui-session.json');
}
export function tuiSessionsDir(homeDir: string = os.homedir()): string {
  return path.join(homeDir, '.gateloom', 'tui-sessions');
}
function safeSessionFile(id: string, homeDir?: string): string | null {
  if (!id || !/^[A-Za-z0-9._-]+$/.test(id) || id.includes('..')) return null;
  return path.join(tuiSessionsDir(homeDir), `${id}.json`);
}
export function newTuiSession(now = Date.now()): TuiSession {
  return {
    id: `tui-${crypto.randomUUID()}`,
    title: 'New session',
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}
export function sessionTitle(messages: TuiMessage[]): string {
  const first = messages.find((m) => m.role === 'user');
  if (!first) return 'New session';
  const text = first.text.replace(/\s+/g, ' ').trim();
  return text.length > 48 ? `${text.slice(0, 48)}…` : text;
}
function normalizeSession(raw: unknown): TuiSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = raw as Partial<TuiSession>;
  if (typeof parsed.id !== 'string' || !Array.isArray(parsed.messages)) return null;
  const messages = parsed.messages.filter(
    (m): m is TuiMessage =>
      Boolean(m) && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string'
  );
  return {
    id: parsed.id,
    title: typeof parsed.title === 'string' && parsed.title ? parsed.title : sessionTitle(messages),
    createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : Date.now(),
    updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    messages,
  };
}
/** Loads the last active persisted TUI session, or creates a fresh one when none exists. */
export function loadTuiSession(homeDir?: string): TuiSession {
  try {
    const raw = JSON.parse(fs.readFileSync(tuiSessionPath(homeDir), 'utf8'));
    const norm = normalizeSession(raw);
    if (norm) return norm;
  } catch {
    // fall through to a fresh session
  }
  return newTuiSession();
}
/** Loads a specific saved session by id (returns null if missing or invalid id). */
export function loadTuiSessionById(id: string, homeDir?: string): TuiSession | null {
  const file = safeSessionFile(id, homeDir);
  if (file) {
    try {
      const norm = normalizeSession(JSON.parse(fs.readFileSync(file, 'utf8')));
      if (norm) return norm;
    } catch {
      // fall through to legacy pointer check
    }
  }
  try {
    const legacy = normalizeSession(JSON.parse(fs.readFileSync(tuiSessionPath(homeDir), 'utf8')));
    if (legacy && legacy.id === id) return legacy;
  } catch {
    // missing
  }
  return null;
}
/** Lists all persisted TUI sessions newest-first (includes legacy tui-session.json). */
export function listTuiSessions(homeDir?: string): TuiSessionSummary[] {
  const byId = new Map<string, TuiSessionSummary>();
  const add = (s: TuiSession | null) => {
    if (!s) return;
    const prev = byId.get(s.id);
    if (!prev || s.updatedAt >= prev.updatedAt) {
      byId.set(s.id, {
        id: s.id,
        title: s.title,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
        messageCount: s.messages.length,
      });
    }
  };
  const dir = tuiSessionsDir(homeDir);
  try {
    for (const entry of fs.readdirSync(dir)) {
      if (!entry.endsWith('.json')) continue;
      try {
        add(normalizeSession(JSON.parse(fs.readFileSync(path.join(dir, entry), 'utf8'))));
      } catch {
        // skip corrupt session file
      }
    }
  } catch {
    // dir not created yet
  }
  try {
    add(normalizeSession(JSON.parse(fs.readFileSync(tuiSessionPath(homeDir), 'utf8'))));
  } catch {
    // no legacy session file
  }
  return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt);
}
export function saveTuiSession(session: TuiSession, homeDir?: string): void {
  const updated: TuiSession = {
    ...session,
    title: sessionTitle(session.messages),
    updatedAt: Date.now(),
  };
  const json = JSON.stringify(updated, null, 2) + '\n';
  const latestFile = tuiSessionPath(homeDir);
  fs.mkdirSync(path.dirname(latestFile), { recursive: true, mode: 0o700 });
  fs.writeFileSync(latestFile, json, { encoding: 'utf8', mode: 0o600 });
  const perIdFile = safeSessionFile(updated.id, homeDir);
  if (perIdFile) {
    fs.mkdirSync(path.dirname(perIdFile), { recursive: true, mode: 0o700 });
    fs.writeFileSync(perIdFile, json, { encoding: 'utf8', mode: 0o600 });
  }
}
export function deleteTuiSession(id: string, homeDir?: string): boolean {
  let removed = false;
  const perIdFile = safeSessionFile(id, homeDir);
  if (perIdFile && fs.existsSync(perIdFile)) {
    fs.rmSync(perIdFile, { force: true });
    removed = true;
  }
  try {
    const legacy = normalizeSession(JSON.parse(fs.readFileSync(tuiSessionPath(homeDir), 'utf8')));
    if (legacy && legacy.id === id) {
      fs.rmSync(tuiSessionPath(homeDir), { force: true });
      removed = true;
    }
  } catch {
    // ignore
  }
  return removed;
}
