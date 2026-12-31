import { beforeEach, describe, expect, it } from 'vitest';
import {
  loadSessions,
  newSessionId,
  saveSessions,
  titleFor,
  transcriptMarkdown,
  type ComposerSession,
} from '../../src/lib/composerSessions.ts';

function stubStorage() {
  const map = new Map<string, string>();
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
    key: () => null,
    length: 0,
  };
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
  return map;
}

beforeEach(() => {
  stubStorage();
});

describe('composer sessions persistence', () => {
  it('round-trips sessions through localStorage', () => {
    const session: ComposerSession = {
      id: 'sess-1',
      title: 'scan my repo',
      createdAt: 1000,
      updatedAt: 2000,
      messages: [{ role: 'user', text: 'scan my repo', id: 'sess-1-m0', sessionId: 'sess-1', ts: 1500 }],
    };
    saveSessions([session]);
    const loaded = loadSessions();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].id).toBe('sess-1');
    expect(loaded[0].messages[0].text).toBe('scan my repo');
  });

  it('backfills id/sessionId/ts for legacy messages without them', () => {
    const legacy = {
      id: 'legacy-1',
      title: 'old',
      createdAt: 500,
      updatedAt: 600,
      messages: [{ role: 'user', text: 'hello' }],
    };
    localStorage.setItem('gateloom.composer.sessions.v1', JSON.stringify([legacy]));
    const loaded = loadSessions();
    expect(loaded[0].messages[0].id).toBe('legacy-1-m0');
    expect(loaded[0].messages[0].sessionId).toBe('legacy-1');
    expect(loaded[0].messages[0].ts).toBe(500);
  });

  it('titleFor truncates long first user messages', () => {
    const long = 'x'.repeat(80);
    expect(titleFor([{ role: 'user', text: long }])).toHaveLength(49);
    expect(titleFor([])).toBe('New session');
  });

  it('transcriptMarkdown renders both roles', () => {
    const md = transcriptMarkdown({
      id: 's1', title: 'T', createdAt: 0, updatedAt: 0,
      messages: [
        { role: 'user', text: 'scan it' },
        { role: 'assistant', text: 'done: 3 findings' },
      ],
    });
    expect(md).toContain('**You:** scan it');
    expect(md).toContain('**GateLoom:** done: 3 findings');
  });

  it('newSessionId produces unique ids', () => {
    expect(newSessionId()).not.toBe(newSessionId());
  });
});
