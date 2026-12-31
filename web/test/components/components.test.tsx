// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AgentSwarmPanel } from '../../src/components/composer/AgentSwarmPanel.tsx';
import { ComposerMessage } from '../../src/components/composer/ComposerMessage.tsx';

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
    expect(screen.getByText(/Agent Swarm \(2 agents\)/)).toBeTruthy();
    expect(screen.getByText(/1 failed \(isolated\)/)).toBeTruthy();
    expect(screen.getByText('Supervisor')).toBeTruthy();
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
