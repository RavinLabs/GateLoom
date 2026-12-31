import { describe, expect, it } from 'vitest';
import { apiReasoningEffort, clampEffort, detectCapability, slotModelForEffort } from '../src/modelCatalog.ts';

describe('detectCapability', () => {
  it('recognizes gpt-5 as a full reasoning model', () => {
    const cap = detectCapability('gpt-5');
    expect(cap.reasoning).toBe(true);
    expect(cap.tools).toBe(true);
    expect(cap.image).toBe(true);
    expect(cap.efforts).toContain('max');
    expect(cap.context).toBeGreaterThan(0);
  });

  it('recognizes gpt-4o-mini as non-reasoning with vision', () => {
    const cap = detectCapability('gpt-4o-mini');
    expect(cap.reasoning).toBe(false);
    expect(cap.efforts).toEqual([]);
    expect(cap.image).toBe(true);
    expect(cap.tools).toBe(true);
  });

  it('recognizes claude and deepseek-r1 reasoning families', () => {
    expect(detectCapability('anthropic/claude-sonnet-4').reasoning).toBe(true);
    expect(detectCapability('deepseek-r1').reasoning).toBe(true);
    expect(detectCapability('deepseek-chat').reasoning).toBe(false);
  });

  it('uses the 256K Kimi K2 window in both model and provider routing', () => {
    expect(detectCapability('moonshotai/kimi-k2').context).toBe(262_144);
  });

  it('unknown models report unknown capabilities honestly', () => {
    const cap = detectCapability('some-obscure-model-9000');
    expect(cap.context).toBeUndefined();
    expect(cap.reasoning).toBe(false);
    expect(cap.tools).toBe(false);
    expect(cap.image).toBe(false);
  });
});

describe('clampEffort + apiReasoningEffort', () => {
  it('clamps unsupported efforts to the nearest supported level', () => {
    expect(clampEffort('gpt-4o-mini', 'high')).toBe('medium');
    expect(clampEffort('gpt-5', 'max')).toBe('max');
    expect(clampEffort('claude-opus-4', 'xhigh')).toBe('high');
  });

  it('maps UI effort to API reasoning_effort only for reasoning models', () => {
    expect(apiReasoningEffort('gpt-5', 'max')).toBe('high');
    expect(apiReasoningEffort('gpt-5', 'minimal')).toBe('low');
    expect(apiReasoningEffort('gpt-4o-mini', 'high')).toBeUndefined();
  });
});

describe('slotModelForEffort', () => {
  const settings = { model: 'base-model', fastModel: 'fast-model', strongModel: 'strong-model' };
  it('routes minimal/low to fast, medium to model, high+ to strong', () => {
    expect(slotModelForEffort(settings, 'minimal')).toBe('fast-model');
    expect(slotModelForEffort(settings, 'medium')).toBe('base-model');
    expect(slotModelForEffort(settings, 'max')).toBe('strong-model');
  });
});
