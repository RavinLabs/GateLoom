import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withReasoningParams } from '../../src/composer/reasoningParams.js';

test('NVIDIA Nano Omni uses its thinking toggle and a bounded reasoning budget', () => {
  const enabled = withReasoningParams({ model: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning' }, 'thinking_toggle', 'high');
  assert.deepEqual(enabled, {
    model: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning',
    chat_template_kwargs: { enable_thinking: true },
    thinking_token_budget: 2_048,
    max_tokens: 4_096,
  });
  const disabled = withReasoningParams({ model: 'nano' }, 'thinking_toggle', 'none');
  assert.deepEqual(disabled, { model: 'nano', chat_template_kwargs: { enable_thinking: false } });
});

test('OpenRouter and OpenAI compatible reasoning use their respective request fields', () => {
  assert.deepEqual(withReasoningParams({}, 'reasoning', 'high'), { reasoning: { effort: 'high' } });
  assert.deepEqual(withReasoningParams({}, 'reasoning_effort', 'medium'), { reasoning_effort: 'medium' });
});

test('Anthropic Messages uses output_config effort', () => {
  assert.deepEqual(withReasoningParams({}, 'reasoning', 'high', true), { output_config: { effort: 'high' } });
});

test('models without discovered or documented effort support get no added request fields', () => {
  assert.deepEqual(withReasoningParams({ model: 'plain-model' }, undefined, undefined), { model: 'plain-model' });
});
