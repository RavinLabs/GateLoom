// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { OpenUiOutput } from '../src/openui/OpenUiOutput.tsx';
import { extractOpenUiSource } from '../src/openui/gateloomLibrary.tsx';

afterEach(cleanup);

describe('OpenUI Lang rendering in GateLoom Composer', () => {
  it('extracts OpenUI Lang from raw or fenced blocks', () => {
    expect(extractOpenUiSource('root = Stack([Heading("Hi", 2)])')).toContain('root = Stack');
    expect(extractOpenUiSource('```openui\nroot = Stack([Text("Hello")])\n```')).toBe('root = Stack([Text("Hello")])');
    expect(extractOpenUiSource('Plain legacy markdown')).toBeNull();
  });

  it('renders KPI cards, tables, headings, and fires Button actions via @openuidev/react-lang', () => {
    const onActionPrompt = vi.fn();
    const program = [
      'root = Stack([head, kpis, tbl, act])',
      'head = Heading("Security Overview", 2)',
      'kpis = Grid([KpiCard("Files", "5", "8 categories", "info"), KpiCard("Findings", "0", "clean", "ok")], 2)',
      'tbl = Table(["Category", "Status"], [["CI/CD", "Checked"], ["Containers", "Checked"]])',
      'act = Button("Run doctor", "/doctor", "primary")',
    ].join('\n');

    const { container } = render(
      <OpenUiOutput text={program} streaming={false} onActionPrompt={onActionPrompt} />,
    );
    expect(screen.getByText('Security Overview')).toBeTruthy();
    expect(screen.getByText('Files')).toBeTruthy();
    expect(screen.getByText('5')).toBeTruthy();
    expect(container.querySelector('table')).toBeTruthy();
    expect(screen.getByText('CI/CD')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Run doctor' }));
    expect(onActionPrompt).toHaveBeenCalledWith('/doctor');
  });

  it('falls back safely to MarkdownText for legacy non-OpenUI messages', () => {
    render(<OpenUiOutput text="**Legacy** message" />);
    expect(screen.getByText('Legacy')).toBeTruthy();
  });
});
