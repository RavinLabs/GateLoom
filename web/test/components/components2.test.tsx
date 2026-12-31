// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

afterEach(cleanup);

vi.mock('../../src/api/api.ts', () => ({
  fetchHealth: vi.fn(async () => ({ ok: true, llmMode: 'deterministic_fallback' })),
  fetchScans: vi.fn(async () => []),
  fetchScan: vi.fn(async () => {
    throw new Error('not found in test');
  }),
  runScan: vi.fn(async () => {
    throw new Error('no scan in test');
  }),
  postComposer: vi.fn(async () => ({ reply: 'ok', intent: { kind: 'doctor' } })),
  fetchGhStatus: vi.fn(async () => ({ available: true, authenticated: false, detail: 'gh installed but not authenticated', login: undefined })),
  fetchGhRepos: vi.fn(async () => []),
  startGhLogin: vi.fn(async () => ({ started: true, url: 'https://github.com/login/device', code: 'ABCD-1234', detail: 'Open the URL' })),
  validateGitHubToken: vi.fn(async () => ({ login: 'octocat', id: 1 })),
  listGitHubRepos: vi.fn(async () => []),
  fetchGitHubPulls: vi.fn(async () => []),
  fetchGitHubWorkflowRuns: vi.fn(async () => []),
  fetchGitHubWorkflows: vi.fn(async () => []),
  getPullRequestFiles: vi.fn(async () => []),
  rerunGitHubAction: vi.fn(async () => {}),
  dispatchGitHubWorkflow: vi.fn(async () => {}),
  fetchOverviewStats: vi.fn(async () => null),
  fetchGitHubActivity: vi.fn(async () => {
    throw new Error('Connect GitHub to see activity.');
  }),
  discoverLlmModels: vi.fn(async () => ['model-a', 'model-b']),
  testLlmConnection: vi.fn(async () => ({ modelCount: 2 })),
  clearScans: vi.fn(async () => 0),
  deleteScan: vi.fn(async () => {}),
  fetchWorkspaceStatus: vi.fn(async () => ({ localEnabled: false, projects: [] })),
  fetchWorkspaceTree: vi.fn(async () => ({ root: '/tmp', truncated: false, entries: 0, tree: [] })),
  fetchWorkspaceFile: vi.fn(async () => ({ root: '/tmp', path: 'x', size: 1, lines: 1, content: 'x' })),
  addWorkspaceProject: vi.fn(async () => ({ project: { id: 'p1', title: 'P', path: '/tmp', available: true }, projects: [] })),
  removeWorkspaceProject: vi.fn(async () => []),
}));

import { Sidebar } from '../../src/components/layout/Sidebar.tsx';
import { ChainList } from '../../src/components/security/ChainList.tsx';
import { DiffPanel } from '../../src/components/security/DiffPanel.tsx';
import { AuditPanel } from '../../src/components/security/AuditPanel.tsx';
import { FindingsList } from '../../src/components/security/FindingsList.tsx';
import { HistoryPanel } from '../../src/components/security/HistoryPanel.tsx';
import { McpPanel } from '../../src/components/settings/McpPanel.tsx';
import { CustomSelect } from '../../src/components/ui/CustomSelect.tsx';
import { RsStartPage } from '../../src/components/sidebar/RsStartPage.tsx';
import { RightSidebar } from '../../src/components/sidebar/RightSidebar.tsx';
import { ProviderPicker } from '../../src/components/composer/ProviderPicker.tsx';
import { ModelsPreview } from '../../src/components/composer/ModelsPreview.tsx';
import { ModelPicker } from '../../src/components/composer/ModelPicker.tsx';
import { ComposerDock } from '../../src/components/composer/ComposerDock.tsx';
import { SettingsPanel } from '../../src/components/settings/SettingsPanel.tsx';
import { OverviewPanel } from '../../src/components/overview/OverviewPanel.tsx';
import { DEFAULT_SETTINGS } from '../../src/lib/settings.ts';
import type { ScanRun } from '../../src/api/api.ts';

function fakeRun(partial: Partial<ScanRun> = {}): ScanRun {
  return {
    id: 'comp2',
    sourceType: 'github',
    sourceRef: 'https://github.com/o/r',
    llmMode: 'deterministic_fallback',
    createdAt: '2026-12-28T00:00:00.000Z',
    completedAt: '2026-12-28T00:00:01.000Z',
    files: [{ path: 'Dockerfile', kind: 'dockerfile', content: 'FROM node\nUSER root\n', syntaxValid: true }],
    findings: [
      { id: 'DF-001:Dockerfile:2', ruleId: 'DF-001', severity: 'high', filePath: 'Dockerfile', line: 2, snippet: 'USER root', title: 'Runs as root', description: 'root desc', status: 'open', remediationHint: 'add USER' },
      { id: 'GH-002:ci.yml:3', ruleId: 'GH-002', severity: 'critical', filePath: '.github/workflows/ci.yml', line: 3, snippet: 'permissions: write-all', title: 'write-all', description: 'd', status: 'fixed_verified', remediationHint: 'fix' },
    ] as ScanRun['findings'],
    chains: [
      {
        id: 'CF-001:TOKEN', chainId: 'CF-001', severity: 'critical', title: 'Secret leak chain',
        whyCrossFileMatters: 'joined matters', explanation: 'explained', relatedFindingIds: [],
        links: [{ filePath: 'Dockerfile', line: 2, snippet: 'ARG TOKEN', role: 'sink', label: 'sink' }],
        status: 'active',
      },
    ] as ScanRun['chains'],
    graph: { nodes: [], edges: [] },
    patchAttempts: [],
    agents: [],
    combinedDiff: '--- a/Dockerfile\n+++ b/Dockerfile\n@@ -1 +1 @@\n+USER node\n-USER root\n',
    auditTrail: [
      { seq: 1, timestamp: '2026-12-28T00:00:00.000Z', stage: 'ingest', actor: 'ingestor', message: 'loaded 1 file', prevHash: '0', hash: 'abc123' },
    ],
    auditChainValid: true,
    summary: {
      totalFiles: 1, totalFindings: 2, suppressedByContext: 0, fixedVerified: 1,
      manualReview: 0, openFindings: 1, crossFileChains: 1, mitigatedChains: 0,
      checksPerformed: [], disclaimer: 'test disclaimer',
    },
    ...partial,
  } as ScanRun;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Sidebar', () => {
  it('navigates on click', () => {
    const onNavigate = vi.fn();
    render(<Sidebar view="overview" onNavigate={onNavigate} llmMode="deterministic_fallback" hasRun={false} rightOpen={true} onToggleRight={vi.fn()} />);
    fireEvent.click(screen.getByText('Composer'));
    expect(onNavigate).toHaveBeenCalledWith('composer');
  });
});

describe('ChainList / DiffPanel / AuditPanel', () => {
  it('renders chain and diff content', () => {
    render(<><ChainList run={fakeRun()} /><DiffPanel run={fakeRun()} /><AuditPanel run={fakeRun()} /></>);
    expect(screen.getByText(/Secret leak chain/)).toBeTruthy();
    expect(screen.getByText(/USER node/)).toBeTruthy();
    expect(screen.getByText(/loaded 1 file/)).toBeTruthy();
  });
});

describe('FindingsList', () => {
  it('filters by search text and opens detail on click', () => {
    const onSelect = vi.fn();
    const { container } = render(<FindingsList run={fakeRun()} selectedId={null} onSelect={onSelect} />);
    expect(container.querySelectorAll('select').length).toBe(0);
    const search = screen.getByPlaceholderText(/Search rule, title, file/);
    fireEvent.change(search, { target: { value: 'GH-002' } });
    expect(screen.queryByText('Runs as root')).toBeNull();
    fireEvent.click(screen.getByText('write-all'));
    expect(onSelect).toHaveBeenCalled();
  });

  it('filters with CustomSelect severity dropdown and clears filters', () => {
    render(<FindingsList run={fakeRun()} selectedId={null} onSelect={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Filter by severity' }));
    fireEvent.click(screen.getByRole('option', { name: /Low/i }));
    expect(screen.getByText(/No findings match the current filters/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Clear filters/i }));
    expect(screen.getByText('Runs as root')).toBeTruthy();
  });

  it('shows clean scan empty state when run has zero findings', () => {
    const onNavigate = vi.fn();
    const clean = { ...fakeRun(), findings: [], chains: [] };
    render(<FindingsList run={clean} selectedId={null} onSelect={vi.fn()} onNavigate={onNavigate} />);
    expect(screen.getByText(/Clean scan — 0 findings detected/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Blast-Radius Graph/i }));
    expect(onNavigate).toHaveBeenCalledWith('graph');
  });

  it('renders detail drawer with remediation and preview action', () => {
    const onPreviewFile = vi.fn();
    const run = fakeRun();
    render(
      <FindingsList
        run={run}
        selectedId={run.findings[0].id}
        onSelect={vi.fn()}
        onPreviewFile={onPreviewFile}
      />
    );
    expect(screen.getByLabelText('Finding details')).toBeTruthy();
    expect(screen.getByText(/Remediation/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Open file/i }));
    expect(onPreviewFile).toHaveBeenCalledWith(run.findings[0].filePath);
  });
});

describe('HistoryPanel', () => {
  it('lists scans and emits select', () => {
    const onSelect = vi.fn();
    render(
      <HistoryPanel
        scans={[{
          id: 'h1', sourceType: 'github', sourceRef: 'https://github.com/o/r', llmMode: 'deterministic_fallback',
          createdAt: '2026-12-28T00:00:00.000Z',
          summary: fakeRun().summary,
        }]}
        loading={false}
        onSelect={onSelect}
        onRefresh={vi.fn()}
      />
    );
    fireEvent.click(screen.getByText('https://github.com/o/r'));
    expect(onSelect).toHaveBeenCalledWith('h1');
  });
});

describe('McpPanel', () => {
  it('shows both stdio and remote snippets', () => {
    render(<McpPanel />);
    expect(screen.getByText(/Remote MCP \(Streamable HTTP/i)).toBeTruthy();
    expect(screen.getByText(/gateloom_scan_local/)).toBeTruthy();
  });
});

describe('CustomSelect', () => {
  it('opens and selects an option', () => {
    const onChange = vi.fn();
    render(<CustomSelect ariaLabel="Pick" value="a" options={[{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }]} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pick' }));
    fireEvent.click(screen.getByText('Beta'));
    expect(onChange).toHaveBeenCalledWith('b');
  });
});

describe('RsStartPage + RightSidebar (no run)', () => {
  it('start cards open surfaces', () => {
    const onOpenSurface = vi.fn();
    render(<RsStartPage run={null} onOpenSurface={onOpenSurface} onOpenView={vi.fn()} />);
    fireEvent.click(screen.getByText('Files'));
    expect(onOpenSurface).toHaveBeenCalledWith('files');
  });

  it('right sidebar shows start page when open with no run', () => {
    render(
      <RightSidebar
        run={null}
        history={[]}
        open={true}
        width={360}
        onWidthChange={vi.fn()}
        onResizingChange={vi.fn()}
        onClose={vi.fn()}
        previewPath={null}
        requestedTab={null}
        onSelectFile={vi.fn()}
        onOpenScan={vi.fn()}
        onRefreshHistory={vi.fn()}
        onOpenView={vi.fn()}
        onOpenPanel={vi.fn()}
        messageCount={0}
        messageChars={0}
      />
    );
    expect(screen.getAllByText(/GateLoom Workspace/).length).toBeGreaterThan(0);
  });
});

describe('ProviderPicker + ModelsPreview + ModelPicker', () => {
  it('provider picker searches and selects', () => {
    const onSelect = vi.fn();
    render(<ProviderPicker selectedId="openai" onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('button', { name: /OpenAI/ }));
    fireEvent.change(screen.getByPlaceholderText('Search providers…'), { target: { value: 'groq' } });
    fireEvent.click(screen.getByText('Groq'));
    expect(onSelect.mock.calls[0][0].id).toBe('groq');
  });

  it('models preview row buttons assign fast/strong', () => {
    const onSelectModel = vi.fn();
    const onSelectFast = vi.fn();
    render(<ModelsPreview models={['m1']} model="" fastModel="" strongModel="" onSelectModel={onSelectModel} onSelectFast={onSelectFast} onSelectStrong={vi.fn()} />);
    fireEvent.click(screen.getByTitle('Use as fast model'));
    expect(onSelectFast).toHaveBeenCalledWith('m1');
  });

  it('model picker disables unsupported efforts for non-reasoning models', () => {
    render(
      <ModelPicker open models={['gpt-4o-mini']} currentModel="gpt-4o-mini" effort="medium" discovering={false} providerLabel="OpenAI" onClose={vi.fn()} onSelect={vi.fn()} onEffort={vi.fn()} onDiscover={vi.fn()} />
    );
    const high = screen.getByRole('button', { name: 'High' }) as HTMLButtonElement;
    expect(high.disabled).toBe(true);
  });

  it('shows Nemotron Nano Omni model context as an estimate and marks its documented modalities', () => {
    const model = 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning';
    render(
      <ModelPicker open models={[model]} currentModel={model} effort="medium" discovering={false} providerLabel="NVIDIA NIM" onClose={vi.fn()} onSelect={vi.fn()} onEffort={vi.fn()} onDiscover={vi.fn()} />
    );
    fireEvent.mouseEnter(screen.getByRole('button', { name: model }));
    expect(screen.getByText('262,144 (model estimate)')).toBeTruthy();
    expect(screen.getByText('Audio')).toBeTruthy();
    expect(screen.getByText('Video')).toBeTruthy();
    expect(screen.getByText('Reasoning · model catalog')).toBeTruthy();
  });
});

describe('ComposerDock', () => {
  it('shows slash menu and sends on button click', () => {
    const onSubmit = vi.fn();
    const onChange = vi.fn();
    render(
      <ComposerDock
        value="/sc"
        onChange={onChange}
        onSubmit={onSubmit}
        busy={false}
        modelLabel="gpt-4o-mini"
        providerLabel="OpenAI"
        effort="medium"
        models={['gpt-4o-mini']}
        discovering={false}
        pickerOpen={false}
        onTogglePicker={vi.fn()}
        onClosePicker={vi.fn()}
        onSelectModel={vi.fn()}
        onEffort={vi.fn()}
        onDiscover={vi.fn()}
        attachments={[]}
        onAttachments={vi.fn()}
        onRemoveAttachment={vi.fn()}
        contextFiles={[]}
        onInsertText={vi.fn()}
      />
    );
    expect(screen.getByRole('menu', { name: 'Commands' })).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Send'));
    expect(onSubmit).toHaveBeenCalled();
  });
});

describe('SettingsPanel', () => {
  it('settings sections switch and save fires', () => {
    render(<SettingsPanel initial={{ ...DEFAULT_SETTINGS }} initialApiKey="" onSave={vi.fn()} onClearHistory={async () => 0} onResetAll={vi.fn()} />);
    fireEvent.click(screen.getByText('AI Provider & Models'));
    expect(screen.getAllByText(/AI Provider & Models/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByText('Save settings'));
  });

  it('lets a per-model context window be typed and blocks invalid values until corrected', () => {
    const onSave = vi.fn();
    render(<SettingsPanel initial={{ ...DEFAULT_SETTINGS, model: 'gpt-5' }} initialApiKey="" onSave={onSave} onClearHistory={async () => 0} onResetAll={vi.fn()} />);
    fireEvent.click(screen.getByText('AI Provider & Models'));
    const input = screen.getByLabelText(/Default model context window \(tokens\)/) as HTMLInputElement;
    fireEvent.change(input, { target: { value: '1' } });
    expect(input.value).toBe('1');
    expect(screen.getByRole('alert').textContent).toMatch(/8,000 to 2,000,000/);
    expect(screen.getByText('Save settings').hasAttribute('disabled')).toBe(true);

    fireEvent.change(input, { target: { value: '420000' } });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByText('Save settings'));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ contextWindows: { 'gpt-5': 420_000 } }), '');
  });
});

describe('OverviewPanel', () => {
  it('renders KPIs and disclaimer for a run', async () => {
    render(<OverviewPanel run={fakeRun()} history={[]} onNavigate={vi.fn()} onPreviewFile={vi.fn()} onOpenScan={vi.fn()} />);
    expect(screen.getByText('test disclaimer')).toBeTruthy();
    await waitFor(() => expect(screen.getByText(/Files Scanned/)).toBeTruthy());
  });
});
