// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { OpenUiOutput } from '../../src/openui/OpenUiOutput.tsx';
import { extractOpenUiSource } from '../../src/openui/gateloomLibrary.tsx';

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

  it('wraps plain or legacy text into OpenUI Lang rendered through @openuidev/react-lang', () => {
    const { container } = render(<OpenUiOutput text={'Legacy message\n- Item one\n- Item two'} />);
    expect(container.querySelector('.oui-root')).toBeTruthy();
    expect(container.querySelector('.oui-list')).toBeTruthy();
    expect(screen.getByText('Legacy message')).toBeTruthy();
    expect(screen.getByText('Item one')).toBeTruthy();
  });

  it('renders creative dashboard components (HeroBanner, StatRing, DonutChart, StepsTimeline, CompareCard, MetricRow)', () => {
    const program = [
      'root = Stack([hero, metrics, ring, donut, steps, cmp])',
      'hero = HeroBanner("GateLoom Report", "Universal 8-category analysis", "VERIFIED", "ok")',
      'metrics = MetricRow([{label: "Tools", value: "27", tone: "info"}, {label: "Chain", value: "VALID", tone: "ok"}])',
      'ring = StatRing("Security Score", 94, 100, "ok", "Grade A")',
      'donut = DonutChart("Visibility", [{label: "Public", value: 5, tone: "ok"}, {label: "Private", value: 2, tone: "warn"}])',
      'steps = StepsTimeline([{title: "Parse AST", status: "done"}, {title: "Correlate", status: "active"}])',
      'cmp = CompareCard("Dockerfile Fix", "BEFORE", "USER root", "AFTER", "USER node")',
    ].join('\n');
    const { container } = render(<OpenUiOutput text={program} />);
    expect(screen.getByText('GateLoom Report')).toBeTruthy();
    expect(screen.getByText('VERIFIED')).toBeTruthy();
    expect(screen.getByText('94%')).toBeTruthy();
    expect(container.querySelector('.oui-donut-wrap')).toBeTruthy();
    expect(container.querySelector('.oui-steps')).toBeTruthy();
    expect(screen.getByText('USER node')).toBeTruthy();
  });

  it('tolerates single-component children and semantic tones on Text without parser errors', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const program = [
      'root = Stack(Card("Summary", "Live", kv))',
      'kv = KeyValue([{key: "Status", value: "OK"}])',
    ].join('\n');
    const programWithTone = [
      'root = Stack([Text("All checks green", "ok"), Section("Details", Grid([Text("Nested", "info")], 1))])',
    ].join('\n');
    try {
      render(<OpenUiOutput text={program} />);
      expect(screen.getByText('Summary')).toBeTruthy();
      expect(screen.getByText('OK')).toBeTruthy();
      render(<OpenUiOutput text={programWithTone} />);
      expect(screen.getByText('All checks green')).toBeTruthy();
      expect(screen.getByText('Nested')).toBeTruthy();
      render(<OpenUiOutput text={'root = Stack([Card("Toned", "Sub", [Text("OK", "ok")], "ok")])'} />);
      expect(screen.getByText('Toned')).toBeTruthy();
      const openuiErrs = [...warnSpy.mock.calls, ...errSpy.mock.calls]
        .map((c) => c.join(' '))
        .filter((s) => s.includes('type-mismatch') || s.includes('excess-args'));
      expect(openuiErrs).toEqual([]);
    } finally {
      warnSpy.mockRestore();
      errSpy.mockRestore();
    }
  });
});
