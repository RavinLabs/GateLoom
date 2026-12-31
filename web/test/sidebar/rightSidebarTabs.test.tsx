// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { RsDetailsTab } from '../../src/components/sidebar/RsDetailsTab.tsx';
import { RsPreviewTab } from '../../src/components/sidebar/RsPreviewTab.tsx';
import { RsRunsTab } from '../../src/components/sidebar/RsRunsTab.tsx';
import type { ScanListItem, ScanRun } from '../../src/api/api.ts';

afterEach(cleanup);

const sampleRun: ScanRun = {
  id: 'scan-abc',
  createdAt: '2026-12-28T10:00:00Z',
  sourceType: 'github',
  sourceRef: 'https://github.com/RavinLabs/GateLoom',
  files: [{ path: 'Dockerfile', kind: 'dockerfile', content: 'FROM node:20\n', syntaxValid: true }],
  findings: [],
  chains: [],
  patches: [],
  unifiedDiff: '',
  auditTrail: [],
  auditChainValid: true,
  llmMode: 'deterministic_fallback',
  llmCalls: [],
  summary: {
    totalFiles: 1,
    totalFindings: 2,
    fixedVerified: 1,
    manualReview: 1,
    suppressed: 0,
    checksPerformed: ['YAML AST line mapping', 'Deterministic re-verification'],
  },
};

const sampleHistory: ScanListItem[] = [
  {
    id: 'scan-abc',
    createdAt: '2026-12-28T10:00:00Z',
    sourceType: 'github',
    sourceRef: 'https://github.com/RavinLabs/GateLoom',
    summary: sampleRun.summary,
  },
];

describe('RightSidebar tabs', () => {
  it('renders RsDetailsTab empty state and full scan details with copy button', () => {
    const { rerender } = render(<RsDetailsTab run={null} githubUrl={null} activePath={null} />);
    expect(screen.getByText(/No scan loaded yet/i)).toBeTruthy();

    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
    rerender(
      <RsDetailsTab
        run={sampleRun}
        githubUrl="https://github.com/RavinLabs/GateLoom/blob/main/Dockerfile"
        activePath="Dockerfile"
      />
    );
    expect(screen.getByText('scan-abc')).toBeTruthy();
    expect(screen.getByText('YAML AST line mapping')).toBeTruthy();
    expect(screen.getByText(/Open Dockerfile on GitHub/i)).toBeTruthy();
    fireEvent.click(screen.getByText(/Copy JSON/i));
  });

  it('renders RsPreviewTab with flagged lines and empty prompt', () => {
    const { rerender } = render(
      <RsPreviewTab activePath={null} githubUrl={null} activeContent={null} activeLines={[]} />
    );
    expect(screen.getByText(/Select a file in the Files tab/i)).toBeTruthy();

    rerender(
      <RsPreviewTab
        activePath="Dockerfile"
        githubUrl="https://github.com/RavinLabs/GateLoom/blob/main/Dockerfile"
        activeContent={'FROM node:20\nUSER root'}
        activeLines={['FROM node:20', 'USER root']}
        activeFlagged={new Set([2])}
      />
    );
    expect(screen.getByText('USER root')).toBeTruthy();
    expect(screen.getByText(/Highlighted lines have findings \(2\)/i)).toBeTruthy();
  });

  it('renders RsRunsTab empty and populated states with click callbacks', () => {
    const onOpenScan = vi.fn();
    const onRefreshHistory = vi.fn();
    const { rerender } = render(
      <RsRunsTab history={[]} run={null} onOpenScan={onOpenScan} onRefreshHistory={onRefreshHistory} />
    );
    expect(screen.getByText(/No saved scan runs yet/i)).toBeTruthy();

    rerender(
      <RsRunsTab
        history={sampleHistory}
        run={sampleRun}
        onOpenScan={onOpenScan}
        onRefreshHistory={onRefreshHistory}
      />
    );
    fireEvent.click(screen.getByText('RavinLabs/GateLoom'));
    expect(onOpenScan).toHaveBeenCalledWith('scan-abc');
    fireEvent.click(screen.getByText('Refresh'));
    expect(onRefreshHistory).toHaveBeenCalledTimes(1);
  });
});
