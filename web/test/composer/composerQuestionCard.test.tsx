// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ComposerQuestionCard } from '../../src/components/composer/ComposerQuestionCard.tsx';

afterEach(cleanup);

describe('ComposerQuestionCard', () => {
  it('preselects recommended option and submits single-select + custom answer', () => {
    const onAnswer = vi.fn();
    render(
      <ComposerQuestionCard
        question={{
          id: 'q-1',
          question: 'Which branch should I inspect?',
          options: ['main', 'develop'],
          multiSelect: false,
          recommended: 'main',
        }}
        onAnswer={onAnswer}
      />,
    );
    expect(screen.getByRole('button', { name: /main/ }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'develop' }));
    fireEvent.change(screen.getByLabelText('Custom answer'), { target: { value: 'check CI too' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onAnswer).toHaveBeenCalledWith('q-1', { selected: ['develop'], custom: 'check CI too' });
  });

  it('supports multi-select and skip', () => {
    const onAnswer = vi.fn();
    render(
      <ComposerQuestionCard
        question={{
          id: 'q-2',
          question: 'Pick categories',
          options: ['Docker', 'K8s', 'IaC'],
          multiSelect: true,
        }}
        onAnswer={onAnswer}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Docker' }));
    fireEvent.click(screen.getByRole('button', { name: 'IaC' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onAnswer).toHaveBeenCalledWith('q-2', { selected: ['Docker', 'IaC'], custom: undefined });

    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(onAnswer).toHaveBeenCalledWith('q-2', { skipped: true });
  });
});
