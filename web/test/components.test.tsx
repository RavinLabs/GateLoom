// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { KpiGrid } from '../src/components/KpiGrid.tsx';
import { AgentSwarmPanel } from '../src/components/AgentSwarmPanel.tsx';
import { ComposerMessage } from '../src/components/ComposerMessage.tsx';
import type { ScanRun } from '../src/api.ts';

function fakeRun(partial: Partial<ScanRun> = {}): ScanRun {
  return {
    id: 'comp-test',
    sourceType: 'paste',
    sourceRef: 'test',
    llmMode: 'deterministic_fallback',
    createdAt: '2026-12-28T00:00:00.000Z',
    files: [],
    findings: [],
    chains: [],
    graph: { nodes: [], edges: [] },
    patchAttempts: [],
    agents: [],
    combinedDiff: '',
    auditTrail: [],
    auditChainValid: true,
    summary: {
      totalFiles: 3, totalFindings: 5, suppressedByContext: 1, fixedVerified: 2,
      manualReview: 1, openFindings: 2, crossFileChains: 4, mitigatedChains: 1,
      checksPerformed: [], disclaimer: 'test disclaimer',
    },
    ...partial,
  } as ScanRun;
}

describe('KpiGrid', () => {
  it('renders summary numbers from the run', () => {
    render(<KpiGrid run={fakeRun()} />);
    expect(screen.getByText('Cross-File Chains (1 mitigated)')).toBeTruthy();
    expect(screen.getByText('VALID')).toBeTruthy();
  });
});

describe('AgentSwarmPanel', () => {
  it('renders agent tree with statuses and durations', () => {
    render(
      <AgentSwarmPanel
        agents={[
          { id: 'supervisor-1', name: 'supervisor', status: 'completed', startedAt: '2026-12-28T00:00:00Z', durationMs: 12, summary: 'done' },
          { id: 'scanner:x-2', name: 'scanner:x', parentId: 'supervisor-1', status: 'failed', startedAt: '2026-12-28T00:00:00Z', durationMs: 0, summary: 'boom' },
        ]}
      />
    );
    expect(screen.getByText(/Agent Swarm \(2 agents, 1 failed \(isolated\)\)/)).toBeTruthy();
    expect(screen.getByText('supervisor')).toBeTruthy();
    expect(screen.getByText('<1ms')).toBeTruthy();
  });
});

describe('ComposerMessage', () => {
  it('renders assistant text with meta and copy button', async () => {
    const onCopy = vi.fn();
    render(
      <ComposerMessage
        msg={{ role: 'assistant', text: 'scan done', intent: 'scan_repo', meta: 'scan_repo · 2 agents · 0.4s', id: 'abcd1234ef' }}
        copied={false}
        onCopy={onCopy}
      />
    );
    expect(screen.getByText(/scan done/)).toBeTruthy();
    expect(screen.getByText('scan_repo · 2 agents · 0.4s')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Copy message'));
    expect(onCopy).toHaveBeenCalledTimes(1);
  });
});
