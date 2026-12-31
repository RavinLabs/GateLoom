import { describe, expect, it } from 'vitest';
import type { ComposerContextSnapshot } from '../../src/api/apiTypes.ts';
import { computeContextStats, formatTokens, inferModelContextBudget, layoutSquarifiedTreemap } from '../../src/lib/contextStats.ts';

function snapshot(
  sessionId: string,
  model: string,
  contextWindowTokens: number,
  requestId: string,
  overrides: Partial<ComposerContextSnapshot> = {},
): ComposerContextSnapshot {
  return {
    requestId,
    sessionId,
    model,
    contextWindowTokens,
    compactionThresholdTokens: Math.floor(contextWindowTokens * 0.78),
    estimatedPromptTokens: 2_000,
    systemTokens: 500,
    conversationTokens: 900,
    toolSchemaTokens: 400,
    toolOutputTokens: 200,
    usage: { promptTokens: 0, completionTokens: 0, reasoningTokens: 0, totalTokens: 0, steps: 0 },
    status: 'estimated',
    ...overrides,
  };
}

describe('computeContextStats', () => {
  it('builds a draft prompt from the active transcript and setup metadata only', () => {
    const stats = computeContextStats(2, 400, {
      sessionId: 'new-session',
      model: 'gpt-5',
      toolMeta: {
        toolCount: 27,
        toolSchemaChars: 8_000,
        systemPromptChars: 4_000,
        categoryCount: 8,
        rulesChars: 240,
      },
    });
    expect(stats.budget).toBe(400_000);
    expect(stats.estimatedUsed).toBe(3_100);
    expect(stats.used).toBe(stats.estimatedUsed);
    expect(stats.isMeasured).toBe(false);
    expect(stats.categories.find((category) => category.id === 'messages')?.tokens).toBe(100);
    expect(stats.categories.find((category) => category.id === 'system')?.tokens).toBe(1_000);
    expect(stats.categories.find((category) => category.id === 'tools')?.tokens).toBe(2_000);
    expect(stats.rawPayload).toMatchObject({ sessionId: null, model: 'gpt-5', contextWindowTokens: 400_000 });
  });

  it('uses the provider prompt count for the active model request', () => {
    const measured = snapshot('s-active', 'claude-sonnet-4', 200_000, 'agent-1-request-2', {
      estimatedPromptTokens: 17_000,
      providerPromptTokens: 12_345,
      providerCompletionTokens: 800,
      usage: { promptTokens: 18_000, completionTokens: 1_000, reasoningTokens: 100, totalTokens: 19_000, steps: 2 },
      status: 'measured',
    });
    const stats = computeContextStats(3, 900, { sessionId: 's-active', model: measured.model, snapshots: [measured] });
    expect(stats.used).toBe(12_345);
    expect(stats.estimatedUsed).toBe(17_000);
    expect(stats.isMeasured).toBe(true);
    expect(stats.usage?.totalTokens).toBe(19_000);
    expect(stats.pct).toBeCloseTo(6.1725);
  });

  it('filters previous sessions and previous model windows from the current meter', () => {
    const oldSession = snapshot('s-old', 'gpt-5', 400_000, 'old-request', { providerPromptTokens: 300_000, status: 'measured' });
    const otherModel = snapshot('s-active', 'gpt-5', 400_000, 'gpt-request', { providerPromptTokens: 70_000, status: 'measured' });
    const active = snapshot('s-active', 'deepseek-chat', 128_000, 'deepseek-request', { providerPromptTokens: 10_000, status: 'measured' });
    const stats = computeContextStats(0, 0, {
      sessionId: 's-active',
      model: 'deepseek-chat',
      snapshots: [oldSession, otherModel, active],
    });
    expect(stats.used).toBe(10_000);
    expect(stats.budget).toBe(128_000);
    expect(stats.timeline).toHaveLength(2);
    expect(stats.rawPayload).toMatchObject({ sessionId: 's-active', model: 'deepseek-chat' });
  });

  it('keeps over-window values visible instead of capping them at 100%', () => {
    const oversized = snapshot('s-active', 'gpt-4o', 128_000, 'overflow', {
      providerPromptTokens: 132_000,
      status: 'measured',
    });
    const stats = computeContextStats(0, 0, { sessionId: 's-active', model: 'gpt-4o', snapshots: [oversized] });
    expect(stats.pct).toBeGreaterThan(100);
    expect(stats.used).toBe(132_000);
  });
});

describe('model context windows', () => {
  it('uses model-catalog values and a clearly bounded fallback', () => {
    expect(inferModelContextBudget('gemini-2.5-pro')).toBe(1_048_576);
    expect(inferModelContextBudget('gpt-4.1')).toBe(1_047_576);
    expect(inferModelContextBudget('gpt-5')).toBe(400_000);
    expect(inferModelContextBudget('claude-sonnet-4')).toBe(200_000);
    expect(inferModelContextBudget('deepseek-chat')).toBe(128_000);
    expect(inferModelContextBudget('llama3.2')).toBe(131_072);
    expect(inferModelContextBudget('custom-unknown')).toBe(128_000);
  });
});

describe('layoutSquarifiedTreemap', () => {
  it('returns no tiles for zero estimated prompt parts and bounded tiles otherwise', () => {
    expect(layoutSquarifiedTreemap([])).toEqual([]);
    const tiles = layoutSquarifiedTreemap([
      { id: 'system', label: 'System', color: '#000', tokens: 100, pct: 50 },
      { id: 'messages', label: 'Messages', color: '#fff', tokens: 100, pct: 50 },
    ]);
    expect(tiles).toHaveLength(2);
    expect(tiles.every((tile) => tile.x >= 0 && tile.y >= 0 && tile.w > 0 && tile.h > 0)).toBe(true);
  });
});

describe('formatTokens', () => {
  it('formats k/M suffixes', () => {
    expect(formatTokens(500)).toBe('500');
    expect(formatTokens(1_500_000)).toBe('1.50M');
    expect(formatTokens(12_000)).toBe('12k');
  });
});
