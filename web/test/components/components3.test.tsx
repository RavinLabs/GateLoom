// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';

afterEach(cleanup);

const mocks = vi.hoisted(() => ({
  postComposer: vi.fn(async () => ({ reply: 'Node v22 · deterministic fallback', intent: { kind: 'doctor' } })),
  respondComposerPermission: vi.fn(async () => {}),
  streamComposer: vi.fn(async (_msg: string, _opts: unknown, onEvent: (ev: { event: string; data: Record<string, unknown> }) => void) => {
    onEvent({ event: 'compacted', data: { count: 4 } });
    onEvent({ event: 'reasoning', data: { delta: 'Checking runtime status…' } });
    onEvent({ event: 'tool_start', data: { id: 'tc1', name: 'gateloom_doctor', args: {} } });
    onEvent({ event: 'tool_output', data: { id: 'tc1', chunk: 'line1-stdout\n' } });
    onEvent({ event: 'tool_done', data: { call: { id: 'tc1', name: 'gateloom_doctor', args: {}, ok: true, durationMs: 4, summary: 'Node v22' } } });
    onEvent({ event: 'text', data: { delta: 'Node v22 · deterministic fallback' } });
    onEvent({ event: 'usage', data: { usage: { promptTokens: 10, completionTokens: 8, reasoningTokens: 4, totalTokens: 18, steps: 2 } } });
    onEvent({ event: 'done', data: { ok: true, reply: 'Node v22 · deterministic fallback', intent: { kind: 'doctor' } } });
  }),
  discoverLlmModels: vi.fn(async () => ['gpt-5']),
}));

vi.mock('../../src/api/api.ts', () => ({
  postComposer: mocks.postComposer,
  streamComposer: mocks.streamComposer,
  respondComposerPermission: mocks.respondComposerPermission,
  discoverLlmModels: mocks.discoverLlmModels,
  fetchGhStatus: vi.fn(async () => ({ available: true, authenticated: false, detail: 'gh not authenticated' })),
  fetchGhRepos: vi.fn(async () => []),
  fetchScans: vi.fn(async () => []),
  fetchScan: vi.fn(async () => {
    throw new Error('nf');
  }),
  runScan: vi.fn(async () => {
    throw new Error('no scan');
  }),
  fetchHealth: vi.fn(async () => ({ ok: true, llmMode: 'deterministic_fallback' })),
  fetchOverviewStats: vi.fn(async () => null),
  fetchGitHubActivity: vi.fn(async () => {
    throw new Error('connect github');
  }),
  validateGitHubToken: vi.fn(async () => ({ login: 'octocat', id: 1 })),
  listGitHubRepos: vi.fn(async () => []),
  startGhLogin: vi.fn(async () => ({ started: false, detail: 'already' })),
  fetchGitHubPulls: vi.fn(async () => []),
  fetchGitHubWorkflowRuns: vi.fn(async () => []),
  fetchGitHubWorkflows: vi.fn(async () => []),
  getPullRequestFiles: vi.fn(async () => []),
  rerunGitHubAction: vi.fn(async () => {}),
  dispatchGitHubWorkflow: vi.fn(async () => {}),
  clearScans: vi.fn(async () => 0),
  deleteScan: vi.fn(async () => {}),
  testLlmConnection: vi.fn(async () => ({ modelCount: 1 })),
  fetchWorkspaceStatus: vi.fn(async () => ({ localEnabled: false, projects: [] })),
  fetchWorkspaceTree: vi.fn(async () => ({ root: '/tmp', truncated: false, entries: 0, tree: [] })),
  fetchWorkspaceFile: vi.fn(async () => ({ root: '/tmp', path: 'x', size: 1, lines: 1, content: 'x' })),
  addWorkspaceProject: vi.fn(async () => ({ project: { id: 'p', title: 'P', path: '/tmp', available: true }, projects: [] })),
  removeWorkspaceProject: vi.fn(async () => []),
}));

import { BottomDock } from '../../src/components/dock/BottomDock.tsx';
import { ContextPanel } from '../../src/components/composer/ContextPanel.tsx';
import { TrajectoryView } from '../../src/components/dock/TrajectoryView.tsx';
import { ComposerPanel } from '../../src/components/composer/ComposerPanel.tsx';
import { DEFAULT_SETTINGS } from '../../src/lib/settings.ts';
import type { ScanRun } from '../../src/api/api.ts';
import type { ComposerContextState } from '../../src/api/apiTypes.ts';

function fakeRun(partial: Partial<ScanRun> = {}): ScanRun {
  return {
    id: 'comp3',
    sourceType: 'github',
    sourceRef: 'https://github.com/o/r',
    llmMode: 'deterministic_fallback',
    createdAt: '2026-12-28T00:00:00.000Z',
    completedAt: '2026-12-28T00:00:01.000Z',
    files: [{ path: 'Dockerfile', kind: 'dockerfile', content: 'FROM node\n', syntaxValid: true }],
    findings: [
      { id: 'DF-001:Dockerfile:2', ruleId: 'DF-001', severity: 'high', filePath: 'Dockerfile', line: 2, snippet: 'USER root', title: 'Runs as root', description: 'd', status: 'open', remediationHint: 'fix' },
    ] as ScanRun['findings'],
    chains: [],
    graph: { nodes: [], edges: [] },
    patchAttempts: [],
    agents: [
      { id: 'supervisor-1', name: 'supervisor', status: 'completed', startedAt: '2026-12-28T00:00:00.000Z', durationMs: 5, summary: 'done' },
      { id: 'scanner:Dockerfile-2', name: 'scanner:Dockerfile', parentId: 'supervisor-1', status: 'completed', startedAt: '2026-12-28T00:00:00.000Z', durationMs: 2, summary: 'scan Dockerfile' },
    ],
    combinedDiff: '',
    auditTrail: [
      { seq: 1, timestamp: '2026-12-28T00:00:00.000Z', stage: 'ingest', actor: 'ingestor', message: 'loaded', prevHash: '0', hash: 'abc' },
    ],
    auditChainValid: true,
    summary: {
      totalFiles: 1, totalFindings: 1, suppressedByContext: 0, fixedVerified: 0,
      manualReview: 0, openFindings: 1, crossFileChains: 0, mitigatedChains: 0,
      checksPerformed: [], disclaimer: 'd',
    },
    ...partial,
  } as ScanRun;
}

function composerContext(overrides: Partial<ComposerContextState> = {}): ComposerContextState {
  return {
    sessionId: 'session-new',
    model: 'gpt-5',
    messageCount: 0,
    messageChars: 0,
    modelContextWindowTokens: 400_000,
    modelContextWindowSource: 'model catalog',
    snapshots: [],
    ...overrides,
  };
}

if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

describe('BottomDock', () => {
  it('renders tab bar and toggles open on tab click', () => {
    render(<BottomDock run={fakeRun()} onRunLoaded={vi.fn()} onRefreshHistory={vi.fn()} />);
    fireEvent.click(screen.getByText(/Terminal/));
    expect(screen.getByText(/Trace/)).toBeTruthy();
  });
});

describe('ContextPanel', () => {
  it('renders the active chat estimate without counting the app scan record', () => {
    render(<ContextPanel context={composerContext()} messageCount={2} messageChars={40} />);
    expect(screen.getByText('gpt-5')).toBeTruthy();
    expect(screen.getByText('model estimate')).toBeTruthy();
    expect(screen.queryByText('Config files')).toBeNull();
  });

  it('uses provider-measured tokens for the current model request', () => {
    const view = render(<ContextPanel context={composerContext({
      snapshots: [{
        requestId: 'agent-a-request-1',
        sessionId: 'session-new',
        model: 'gpt-5',
        contextWindowTokens: 400_000,
        compactionThresholdTokens: 312_000,
        estimatedPromptTokens: 1_900,
        systemTokens: 700,
        conversationTokens: 800,
        toolSchemaTokens: 400,
        toolOutputTokens: 0,
        providerPromptTokens: 1_234,
        providerCompletionTokens: 56,
        usage: { promptTokens: 1_234, completionTokens: 56, reasoningTokens: 0, totalTokens: 1_290, steps: 1 },
        status: 'measured',
      }],
    })} />);
    expect(view.getByText(/1\.2k \/ 400k · provider measured/)).toBeTruthy();
    fireEvent.click(view.getByRole('tab', { name: 'Usage' }));
    expect(view.getByText(/Current agent turn usage/)).toBeTruthy();
  });

  it('renders a fresh session without carrying old usage', () => {
    const view = render(<ContextPanel context={composerContext({ sessionId: 'session-new', snapshots: [] })} />);
    expect(view.getAllByText('draft').length).toBeGreaterThan(0);
    expect(view.queryByText(/provider measured/)).toBeNull();
  });
});

describe('TrajectoryView', () => {
  it('lists agent events for a run and empty state for null', () => {
    const { rerender } = render(<TrajectoryView run={fakeRun()} />);
    expect(screen.getByText(/supervisor/)).toBeTruthy();
    rerender(<TrajectoryView run={null} />);
    expect(screen.getByText(/No trajectory|run a scan|No scan/i)).toBeTruthy();
  });
});

describe('ComposerPanel send flow (mocked composer API)', () => {
  it('sends a doctor message and renders the reply', async () => {
    render(
      <ComposerPanel
        run={null}
        history={[]}
        settings={{ ...DEFAULT_SETTINGS }}
        llmKey=""
        onSelectModel={vi.fn()}
        onRunLoaded={vi.fn()}
        onOpenScan={vi.fn()}
        onRefreshHistory={vi.fn()}
        onScanFiles={async () => fakeRun()}
      />
    );
    fireEvent.change(screen.getByLabelText('Composer message'), { target: { value: 'doctor' } });
    fireEvent.click(screen.getByLabelText('Send'));
    await waitFor(() => expect(screen.getByText(/deterministic fallback/)).toBeTruthy());
    expect(screen.getByText('gateloom_doctor')).toBeTruthy();
    expect(mocks.streamComposer).toHaveBeenCalled();
  });
});
