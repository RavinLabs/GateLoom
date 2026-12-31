import type { ComposerMsg } from '../components/composer/ComposerMessage.tsx';
export interface ComposerSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ComposerMsg[];
}
const KEY = 'gateloom.composer.sessions.v1';
const MAX_SESSIONS = 20;
export function newSessionId(): string {
  return `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
export function loadSessions(): ComposerSession[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ComposerSession[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((s) => s && typeof s.id === 'string' && Array.isArray(s.messages))
      .slice(0, MAX_SESSIONS)
      .map((s) => ({
        ...s,
        messages: s.messages.map((m, i) => ({
          ...m,
          id: m.id ?? `${s.id}-m${i}`,
          sessionId: m.sessionId ?? s.id,
          ts: m.ts ?? s.createdAt,
        })),
      }));
  } catch {
    return [];
  }
}
export function saveSessions(sessions: ComposerSession[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(sessions.slice(0, MAX_SESSIONS)));
  } catch {
    // storage full/unavailable — sessions simply won't persist
  }
}
export function clearLocalSessions(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore storage errors
  }
}
export function titleFor(messages: ComposerMsg[]): string {
  const firstUser = messages.find((m) => m.role === 'user');
  if (!firstUser) return 'New session';
  const text = firstUser.text.replace(/\s+/g, ' ').trim();
  return text.length > 48 ? `${text.slice(0, 48)}…` : text;
}
export function transcriptMarkdown(session: ComposerSession): string {
  const lines = [`# GateLoom Composer — ${session.title}`, ''];
  for (const m of session.messages) {
    lines.push(m.role === 'user' ? `**You:** ${m.text}` : `**GateLoom:** ${m.text}`, '');
  }
  return lines.join('\n');
}
