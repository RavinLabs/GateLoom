// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RsBrowserTab } from '../../src/components/sidebar/RsBrowserTab.tsx';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/browser/status')) {
        return new Response(JSON.stringify({ level1: true, level2Enabled: false, mode: 'headers' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('/api/browser/scan')) {
        return new Response(
          JSON.stringify({
            url: 'https://example.com',
            finalUrl: 'https://example.com',
            statusCode: 200,
            durationMs: 42,
            grade: 'A',
            score: 95,
            https: true,
            checks: [
              {
                id: 'hsts',
                label: 'HSTS',
                status: 'pass',
                value: 'max-age=31536000',
                detail: 'Enabled',
                remediation: '',
              },
            ],
            headers: { 'strict-transport-security': 'max-age=31536000' },
            scannedAt: '2026-12-29T16:00:00Z',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 404 });
    }),
  );
});

describe('RsBrowserTab', () => {
  it('renders bookmarks on home screen, navigates via omnibox, and isolates history per userId', async () => {
    const { rerender } = render(<RsBrowserTab userId="user-a" />);
    expect(screen.getByText('GateLoom')).toBeTruthy();

    const input = screen.getByPlaceholderText(/Search or enter address/i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'example.com' } });
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => {
      expect(screen.getByText('HSTS')).toBeTruthy();
      expect(screen.getByText('A')).toBeTruthy();
    });

    // History stored strictly under user-a
    const storedA = JSON.parse(localStorage.getItem('gateloom-browser-history:user-a') ?? '[]') as string[];
    expect(storedA).toContain('https://example.com');
    expect(localStorage.getItem('gateloom-browser-history:user-b')).toBeNull();

    // Switching userId isolates saved history view
    rerender(<RsBrowserTab userId="user-b" />);
    fireEvent.click(screen.getByLabelText('Home'));
    expect(screen.queryByText('https://example.com')).toBeNull();
  });

  it('supports zoom controls and clear history inside the menu', () => {
    localStorage.setItem('gateloom-browser-history:u1', JSON.stringify(['https://github.com']));
    render(<RsBrowserTab userId="u1" />);

    fireEvent.click(screen.getByLabelText(/More browser options/i));
    expect(screen.getByText('100%')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Zoom in'));
    expect(screen.getByText('110%')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Zoom out'));
    expect(screen.getByText('100%')).toBeTruthy();

    fireEvent.click(screen.getByText(/Clear history/i));
    expect(localStorage.getItem('gateloom-browser-history:u1')).toBeNull();
  });
});
