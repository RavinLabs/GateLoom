// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AdminPanel } from '../../src/components/admin/AdminPanel.tsx';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('AdminPanel', () => {
  it('renders all 4 organized tabs with KPIs, GitHub Apps, System & Controls, and Audit Logs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/admin/overview')) {
          return new Response(
            JSON.stringify({
              totalUsers: 2,
              activeSessions: 3,
              suspendedUsers: 1,
              totalScans: 5,
              totalStorageBytes: 20480,
              totalInstallations: 1,
              users: [
                {
                  id: 'admin:1',
                  login: 'owner',
                  avatarUrl: '',
                  role: 'super_admin',
                  plan: 'team',
                  suspended: false,
                  scanCount: 2,
                  storageBytes: 8192,
                  activeSessions: 2,
                  installationCount: 1,
                  createdAt: '2026-12-01T00:00:00Z',
                  lastLoginAt: '2026-12-29T10:00:00Z',
                },
                {
                  id: 'u-2',
                  login: 'alice',
                  avatarUrl: '',
                  role: 'user',
                  plan: 'free',
                  suspended: true,
                  scanCount: 3,
                  storageBytes: 12288,
                  activeSessions: 1,
                  installationCount: 0,
                  createdAt: '2026-12-05T00:00:00Z',
                  lastLoginAt: '2026-12-28T10:00:00Z',
                },
              ],
              installations: [
                {
                  installationId: '1988',
                  userId: 'admin:1',
                  ownerLogin: 'owner',
                  accountLogin: 'RavinLabs',
                  accountType: 'Organization',
                  createdAt: '2026-12-20T00:00:00Z',
                },
              ],
              recentEvents: [
                { id: 1, userId: 'u-2', action: 'user_suspended', requestId: 'req-1', ts: '2026-12-29T10:05:00Z' },
              ],
              system: {
                nodeVersion: 'v22.0.0',
                platform: 'linux',
                uptimeSec: 3660,
                rssBytes: 64 * 1024 * 1024,
                heapUsedBytes: 32 * 1024 * 1024,
                dbSizeBytes: 512 * 1024,
                authRequired: true,
                localPathsAllowed: false,
                oauthConfigured: true,
                githubAppConfigured: true,
                adminAuthConfigured: true,
                serverTime: '2026-12-29T12:00:00Z',
              },
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          );
        }
        if (url.includes('/api/browser/status')) {
          return new Response(JSON.stringify({ level1: true, level2Enabled: false, mode: 'headers' }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response('{}', { status: 404 });
      }),
    );

    render(<AdminPanel currentUserId="admin:1" />);
    await waitFor(() => {
      expect(screen.getByText('@owner')).toBeTruthy();
      expect(screen.getByText('@alice')).toBeTruthy();
    });

    // Filter chip
    fireEvent.click(screen.getByRole('button', { name: 'Suspended' }));
    expect(screen.queryByText('@owner')).toBeNull();
    expect(screen.getByText('@alice')).toBeTruthy();

    // GitHub Apps tab
    fireEvent.click(screen.getByRole('tab', { name: /GitHub Apps/i }));
    expect(screen.getByText('@RavinLabs')).toBeTruthy();

    // System & Controls tab
    fireEvent.click(screen.getByRole('tab', { name: /System & Controls/i }));
    expect(screen.getByText('v22.0.0 · linux')).toBeTruthy();
    expect(screen.getByText('Level 2: Disabled')).toBeTruthy();

    // Audit Logs tab
    fireEvent.click(screen.getByRole('tab', { name: /Audit Logs/i }));
    expect(screen.getByText('user_suspended')).toBeTruthy();
  });
});
