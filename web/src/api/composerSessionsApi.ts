import type { ComposerSession } from '../lib/composerSessions.ts';
import type { ComposerMsg } from '../components/composer/ComposerMessage.tsx';

export interface RemoteSessionMeta {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messageCount: number;
}

function authHeaders(): Record<string, string> {
  try {
    const token = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('gateloom-session-token') : null;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

export async function fetchRemoteSessions(): Promise<RemoteSessionMeta[]> {
  const res = await fetch('/api/composer/sessions', { credentials: 'include', headers: authHeaders() });
  if (!res.ok) return [];
  const data = (await res.json()) as { sessions?: RemoteSessionMeta[] };
  return Array.isArray(data.sessions) ? data.sessions : [];
}

export async function fetchRemoteSession(id: string): Promise<ComposerSession | null> {
  const res = await fetch(`/api/composer/sessions/${encodeURIComponent(id)}`, { credentials: 'include', headers: authHeaders() });
  if (!res.ok) return null;
  const data = (await res.json()) as { session?: RemoteSessionMeta & { messages?: ComposerMsg[] } };
  if (!data.session) return null;
  return {
    id: data.session.id,
    title: data.session.title,
    createdAt: data.session.createdAt,
    updatedAt: data.session.updatedAt,
    messages: Array.isArray(data.session.messages) ? data.session.messages : [],
  };
}

export async function saveRemoteSession(session: ComposerSession): Promise<number> {
  const res = await fetch(`/api/composer/sessions/${encodeURIComponent(session.id)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({
      title: session.title,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      messages: session.messages,
    }),
  });
  return res.status;
}

export async function renameRemoteSession(id: string, title: string): Promise<boolean> {
  const res = await fetch(`/api/composer/sessions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ title }),
  });
  return res.ok;
}

export async function deleteRemoteSession(id: string): Promise<boolean> {
  const res = await fetch(`/api/composer/sessions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: authHeaders(),
  });
  return res.ok;
}
