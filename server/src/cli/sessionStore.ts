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

export function tuiSessionPath(homeDir: string = os.homedir()): string {
  return path.join(homeDir, '.gateloom', 'tui-session.json');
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

/** Loads the persisted TUI session, or creates a fresh one when none exists. */
export function loadTuiSession(homeDir?: string): TuiSession {
  try {
    const raw = fs.readFileSync(tuiSessionPath(homeDir), 'utf8');
    const parsed = JSON.parse(raw) as TuiSession;
    if (parsed && typeof parsed.id === 'string' && Array.isArray(parsed.messages)) {
      return {
        id: parsed.id,
        title: typeof parsed.title === 'string' ? parsed.title : sessionTitle(parsed.messages),
        createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : Date.now(),
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
        messages: parsed.messages.filter(
          (m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string'
        ),
      };
    }
  } catch {
    // fall through to a fresh session
  }
  return newTuiSession();
}

export function saveTuiSession(session: TuiSession, homeDir?: string): void {
  const file = tuiSessionPath(homeDir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const updated: TuiSession = { ...session, title: sessionTitle(session.messages), updatedAt: Date.now() };
  fs.writeFileSync(file, JSON.stringify(updated, null, 2) + '\n', 'utf8');
}
