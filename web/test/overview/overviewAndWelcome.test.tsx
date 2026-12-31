// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { OverviewEmptyDashboard } from '../../src/components/overview/OverviewEmptyDashboard.tsx';
import { ComposerWelcome } from '../../src/components/composer/ComposerWelcome.tsx';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('OverviewEmptyDashboard', () => {
  it('loads connected GitHub App repos, triggers scan, and shows inline error banner', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/overview/stats')) {
          return new Response(
            JSON.stringify({ totalScans: 0, totalFindings: 0, storageBytes: 4096, recentActivity: [] }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          );
        }
        if (url.includes('/api/github-app/status')) {
          return new Response(
            JSON.stringify({
              configured: true,
              slug: 'gateloom-security',
              installUrl: 'https://github.com/apps/gateloom-security/installations/new',
              manageUrl: 'https://github.com/settings/installations/123',
              installations: [{ installationId: '123', accountLogin: 'RavinLabs', accountType: 'Organization' }],
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          );
        }
        if (url.includes('/api/github-app/repos')) {
          return new Response(
            JSON.stringify({
              repos: [
                {
                  id: 1,
                  fullName: 'RavinLabs/GateLoom',
                  owner: 'RavinLabs',
                  name: 'GateLoom',
                  defaultBranch: 'main',
                  private: false,
                  installationId: '123',
                },
              ],
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          );
        }
        return new Response('{}', { status: 404 });
      }),
    );

    const onNavigate = vi.fn();
    const onScanRepo = vi.fn();
    render(
      <OverviewEmptyDashboard
        onNavigate={onNavigate}
        onScanRepo={onScanRepo}
        scanError="No scannable config found"
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('RavinLabs/GateLoom')).toBeTruthy();
      expect(screen.getByText(/Connected · RavinLabs/i)).toBeTruthy();
    });
    expect(screen.getByRole('alert').textContent).toContain('No scannable config found');

    fireEvent.click(screen.getByRole('button', { name: /^Scan$/i }));
    expect(onScanRepo).toHaveBeenCalledWith('https://github.com/RavinLabs/GateLoom');

    fireEvent.click(screen.getByRole('button', { name: /Open Composer/i }));
    expect(onNavigate).toHaveBeenCalledWith('composer');
  });
});

describe('ComposerWelcome', () => {
  it('renders starter cards and invokes onSend when clicked', () => {
    const onSend = vi.fn();
    render(<ComposerWelcome busy={false} onSend={onSend} />);
    expect(screen.getByText('What should GateLoom inspect?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Scan a repository/i }));
    expect(onSend).toHaveBeenCalledWith('Scan my workspace');
    fireEvent.click(screen.getByRole('button', { name: /Explain CF-001/i }));
    expect(onSend).toHaveBeenCalledWith('Explain CF-001');
  });
});
