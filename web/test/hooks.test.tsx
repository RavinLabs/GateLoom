// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  fetchGhStatus: vi.fn(async () => ({ available: true, authenticated: true, login: 'octocat', detail: 'gh authenticated as octocat' })),
  fetchGhRepos: vi.fn(async () => [{ fullName: 'o/r', url: 'https://github.com/o/r', isPrivate: false, description: null, updatedAt: '' }]),
  validateGitHubToken: vi.fn(async () => ({ login: 'octocat', id: 7 })),
  listGitHubRepos: vi.fn(async () => []),
  startGhLogin: vi.fn(async () => ({ started: false, detail: 'Already authenticated as octocat.' })),
  fetchWorkspaceStatus: vi.fn(async () => ({ localEnabled: true, defaultRoot: '/tmp/ws', projects: [] })),
  fetchWorkspaceTree: vi.fn(async () => ({ root: '/tmp/ws', truncated: false, entries: 1, tree: [{ name: 'Dockerfile', path: 'Dockerfile', type: 'file', children: [] }] })),
  fetchWorkspaceFile: vi.fn(async () => ({ root: '/tmp/ws', path: 'Dockerfile', size: 9, lines: 1, content: 'FROM node\n' })),
  addWorkspaceProject: vi.fn(async () => ({ project: { id: 'p1', title: 'ws', path: '/tmp/ws', available: true }, projects: [] })),
  removeWorkspaceProject: vi.fn(async () => []),
}));

vi.mock('../src/api.ts', () => ({
  fetchGhStatus: mocks.fetchGhStatus,
  fetchGhRepos: mocks.fetchGhRepos,
  validateGitHubToken: mocks.validateGitHubToken,
  listGitHubRepos: mocks.listGitHubRepos,
  startGhLogin: mocks.startGhLogin,
  fetchWorkspaceStatus: mocks.fetchWorkspaceStatus,
  fetchWorkspaceTree: mocks.fetchWorkspaceTree,
  fetchWorkspaceFile: mocks.fetchWorkspaceFile,
  addWorkspaceProject: mocks.addWorkspaceProject,
  removeWorkspaceProject: mocks.removeWorkspaceProject,
}));

import { useGitHubConnection } from '../src/useGitHubConnection.ts';
import { useWorkspaceFiles } from '../src/useWorkspaceFiles.ts';
import { usePanelResize } from '../src/usePanelResize.ts';
import { useLiveEvents } from '../src/useLiveEvents.ts';

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  mocks.fetchGhStatus.mockResolvedValue({ available: true, authenticated: true, login: 'octocat', detail: 'gh authenticated as octocat' });
  mocks.fetchGhRepos.mockResolvedValue([{ fullName: 'o/r', url: 'https://github.com/o/r', isPrivate: false, description: null, updatedAt: '' }]);
  mocks.fetchWorkspaceStatus.mockResolvedValue({ localEnabled: true, defaultRoot: '/tmp/ws', projects: [] });
});

describe('useGitHubConnection', () => {
  it('loads gh status and repos on mount', async () => {
    const { result } = renderHook(() => useGitHubConnection());
    await waitFor(() => expect(result.current.ghAuthed).toBe(true));
    expect(result.current.ghLoginName).toBe('octocat');
    expect(result.current.allRepos).toContain('o/r');
  });

  it('connects a token and persists it to sessionStorage', async () => {
    const { result } = renderHook(() => useGitHubConnection());
    await waitFor(() => expect(result.current.ghAuthed).toBe(true));
    await act(async () => {
      result.current.setToken('tok-123');
    });
    await act(async () => {
      await result.current.connectToken();
    });
    expect(sessionStorage.getItem('gateloom-github-token')).toBe('tok-123');
    await act(async () => {
      result.current.disconnectToken();
    });
    expect(sessionStorage.getItem('gateloom-github-token')).toBeNull();
  });
});

describe('useWorkspaceFiles', () => {
  it('loads status, tree, and opens a disk file into preview state', async () => {
    const onSelectFile = vi.fn();
    const openSurface = vi.fn();
    const { result } = renderHook(() => useWorkspaceFiles({ onSelectFile, openSurface }));
    await waitFor(() => expect(result.current.localEnabled).toBe(true));
    await act(async () => {
      await result.current.loadFolder(undefined, '/tmp/ws');
    });
    expect(result.current.wsTree).toHaveLength(1);
    await act(async () => {
      await result.current.openDiskFile('Dockerfile');
    });
    expect(result.current.diskPreview?.content).toContain('FROM node');
    expect(onSelectFile).toHaveBeenCalledWith('Dockerfile');
  });
});

describe('usePanelResize', () => {
  it('drag updates call onWidthChange and end clears resizing', () => {
    const onWidthChange = vi.fn();
    const onResizingChange = vi.fn();
    const { result } = renderHook(() => usePanelResize(360, onWidthChange, onResizingChange));
    const down = { preventDefault: () => {}, clientX: 500 } as React.PointerEvent<HTMLDivElement>;
    act(() => {
      result.current.startResize(down);
    });
    expect(onResizingChange).toHaveBeenCalledWith(true);
    act(() => {
      window.dispatchEvent(new PointerEvent('pointermove', { clientX: 450 }));
    });
    expect(onWidthChange).toHaveBeenCalled();
    act(() => {
      window.dispatchEvent(new PointerEvent('pointerup'));
    });
    expect(onResizingChange).toHaveBeenCalledWith(false);
  });
});

class FakeEventSource {
  static instances: FakeEventSource[] = [];
  listeners = new Map<string, Array<(ev: unknown) => void>>();
  onerror: (() => void) | null = null;
  closed = false;
  constructor(public url: string) {
    FakeEventSource.instances.push(this);
  }
  addEventListener(type: string, fn: (ev: unknown) => void) {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
  }
  emit(type: string, data?: unknown) {
    for (const fn of this.listeners.get(type) ?? []) fn({ data: data === undefined ? '' : JSON.stringify(data) });
  }
  close() {
    this.closed = true;
  }
}

describe('useLiveEvents', () => {
  it('connects, forwards scan events, reports reconnecting on error, closes on unmount', async () => {
    FakeEventSource.instances = [];
    vi.stubGlobal('EventSource', FakeEventSource as unknown as typeof EventSource);
    const onScanSaved = vi.fn();
    const onScanDeleted = vi.fn();
    const { result, unmount } = renderHook(() => useLiveEvents({ onScanSaved, onScanDeleted }));
    const es = FakeEventSource.instances[0];
    expect(es).toBeTruthy();
    act(() => {
      es.emit('connected');
    });
    await waitFor(() => expect(result.current).toBe('connected'));
    act(() => {
      es.emit('scan:saved', { id: 's1', sourceType: 'paste', sourceRef: 'x', llmMode: 'deterministic_fallback', createdAt: '2026-01-01', summary: {} });
      es.emit('scan:deleted', { id: 's1' });
      es.emit('scan:saved', null as unknown as string);
    });
    expect(onScanSaved).toHaveBeenCalledTimes(1);
    expect(onScanDeleted).toHaveBeenCalledWith('s1');
    act(() => {
      es.onerror?.();
    });
    expect(result.current).toBe('reconnecting');
    unmount();
    expect(es.closed).toBe(true);
    vi.unstubAllGlobals();
  });
});
