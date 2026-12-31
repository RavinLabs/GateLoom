// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ComposerQueueBar, type QueuedPrompt } from '../../src/components/composer/ComposerQueueBar.tsx';

afterEach(cleanup);

function makeItems(): QueuedPrompt[] {
  return [
    { id: 'q1', text: 'Check Dockerfile USER', attachments: [], createdAt: 1 },
    { id: 'q2', text: 'Audit vercel.json headers', attachments: [{ name: 'vercel.json', content: '{}', isImage: false }], createdAt: 2 },
  ];
}

describe('ComposerQueueBar', () => {
  it('renders nothing when queue is empty', () => {
    const { container } = render(
      <ComposerQueueBar
        items={[]}
        busy={true}
        onReorder={vi.fn()}
        onSteer={vi.fn()}
        onUndo={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
        onClear={vi.fn()}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('shows queued items, Steer label when busy, and Run label when paused', () => {
    const { rerender } = render(
      <ComposerQueueBar
        items={makeItems()}
        busy={true}
        onReorder={vi.fn()}
        onSteer={vi.fn()}
        onUndo={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
        onClear={vi.fn()}
      />,
    );
    expect(screen.getByText('Queue (2)')).toBeTruthy();
    expect(screen.getByText('Check Dockerfile USER')).toBeTruthy();
    expect(screen.getByText('vercel.json')).toBeTruthy();
    expect(screen.getAllByText('Steer')).toHaveLength(2);

    rerender(
      <ComposerQueueBar
        items={makeItems()}
        busy={false}
        onReorder={vi.fn()}
        onSteer={vi.fn()}
        onUndo={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
        onClear={vi.fn()}
      />,
    );
    expect(screen.getAllByText('Run')).toHaveLength(2);
  });

  it('wires steer, undo, inline edit, remove, and clear actions', () => {
    const onSteer = vi.fn();
    const onUndo = vi.fn();
    const onEdit = vi.fn();
    const onRemove = vi.fn();
    const onClear = vi.fn();
    render(
      <ComposerQueueBar
        items={makeItems()}
        busy={true}
        onReorder={vi.fn()}
        onSteer={onSteer}
        onUndo={onUndo}
        onEdit={onEdit}
        onRemove={onRemove}
        onClear={onClear}
      />,
    );

    fireEvent.click(screen.getByLabelText('Steer message 2'));
    expect(onSteer).toHaveBeenCalledWith('q2');

    fireEvent.click(screen.getByLabelText('Undo queued message 1'));
    expect(onUndo).toHaveBeenCalledWith('q1');

    fireEvent.click(screen.getByLabelText('Edit queued message 1'));
    const input = screen.getByLabelText('Edit queued message');
    fireEvent.change(input, { target: { value: 'Check Dockerfile & Compose' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onEdit).toHaveBeenCalledWith('q1', 'Check Dockerfile & Compose');

    fireEvent.click(screen.getByLabelText('Remove queued message 2'));
    expect(onRemove).toHaveBeenCalledWith('q2');

    fireEvent.click(screen.getByText('Clear'));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('supports drag-and-drop reordering between queue items', () => {
    const onReorder = vi.fn();
    const { container } = render(
      <ComposerQueueBar
        items={makeItems()}
        busy={true}
        onReorder={onReorder}
        onSteer={vi.fn()}
        onUndo={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
        onClear={vi.fn()}
      />,
    );

    const first = container.querySelector('[data-queue-id="q1"]')!;
    const second = container.querySelector('[data-queue-id="q2"]')!;
    const dataTransfer = {
      effectAllowed: 'move',
      dropEffect: 'move',
      setData: vi.fn(),
      getData: vi.fn(),
    };

    fireEvent.dragStart(first, { dataTransfer });
    fireEvent.dragOver(second, { dataTransfer, clientY: 100 });
    fireEvent.drop(second, { dataTransfer, clientY: 100 });
    expect(onReorder).toHaveBeenCalledWith(0, 1);
  });
});
