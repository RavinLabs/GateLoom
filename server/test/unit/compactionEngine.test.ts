import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clipToolOutputString,
  compactHistory,
  compactInLoopMessages,
  computeCompactionThreshold,
  detectModelContextWindow,
  estimateMessagesTokens,
  isAnthropicEndpoint,
  isContextOverflowError,
  isOpenAIEndpoint,
  shrinkTranscriptMessages,
  type CompactableMessage,
} from '../../src/composer/compact.js';

test('computeCompactionThreshold clamps trigger ratio between 75% and 98%', () => {
  assert.equal(computeCompactionThreshold(100_000, 0.5), 75_000);
  assert.equal(computeCompactionThreshold(100_000, 0.78), 78_000);
  assert.equal(computeCompactionThreshold(100_000, 0.999), 98_000);
});

test('isContextOverflowError detects real HTTP 400/413 overflow messages only', () => {
  assert.equal(isContextOverflowError(413, 'Payload too large'), true);
  assert.equal(isContextOverflowError(400, 'maximum context length is 128000 tokens'), true);
  assert.equal(isContextOverflowError(400, 'invalid json syntax'), false);
  assert.equal(isContextOverflowError(500, 'maximum context length'), false);
});

test('clipToolOutputString preserves head and tail while bounding size', () => {
  const big = `HEAD_MARKER_${'x'.repeat(30_000)}_TAIL_MARKER`;
  const clipped = clipToolOutputString(big, 4_000);
  assert.ok(clipped.includes('HEAD_MARKER_'));
  assert.ok(clipped.includes('_TAIL_MARKER'));
  assert.ok(clipped.includes('truncated'));
  assert.ok(clipped.length <= 4_100);
});

test('shrinkTranscriptMessages applies OpenCode progressive shrinking levels', () => {
  const msgs: CompactableMessage[] = [
    { role: 'user', content: 'Audit repo RavinLabs/GateLoom' },
    {
      role: 'assistant',
      content: null,
      tool_calls: [{ id: 't1', type: 'function', function: { name: 'gateloom_scan_repo', arguments: 'a'.repeat(1_000) } }],
    },
    { role: 'tool', tool_call_id: 't1', content: 'z'.repeat(8_000) },
  ];
  const l1 = shrinkTranscriptMessages(msgs, 1);
  assert.ok((l1[2].content?.length ?? 0) < 2_200);
  const l2 = shrinkTranscriptMessages(msgs, 2);
  assert.equal(l2[2].content, '[tool output omitted during compaction]');
  const l3 = shrinkTranscriptMessages(msgs, 3);
  assert.equal(l3.length, 1);
  assert.equal(l3[0].role, 'user');
  const l4 = shrinkTranscriptMessages(msgs, 4);
  assert.equal(l4.length, 0);
});

test('compactInLoopMessages preserves system prompt, tool_call pairs, and <subagents> snapshot', async () => {
  const messages: CompactableMessage[] = [
    { role: 'system', content: 'SYSTEM PROMPT' },
    { role: 'user', content: 'Inspect multiple services and audit everything.' },
    {
      role: 'assistant',
      content: null,
      tool_calls: [{ id: 'call-1', type: 'function', function: { name: 'gateloom_osv_audit', arguments: '{}' } }],
    },
    { role: 'tool', tool_call_id: 'call-1', content: 'A'.repeat(20_000) },
    {
      role: 'assistant',
      content: null,
      tool_calls: [{ id: 'call-2', type: 'function', function: { name: 'gateloom_doctor', arguments: '{}' } }],
    },
    { role: 'tool', tool_call_id: 'call-2', content: 'OK tiny result' },
  ];
  const before = estimateMessagesTokens(messages);
  const res = await compactInLoopMessages(messages, {
    reason: 'auto',
    settings: { keepTokens: 200 },
    subagents: [{ subagentId: 'agent-main:sub-1', role: 'CI/CD Auditor', status: 'completed', summary: '2 checks ok' }],
  });
  assert.equal(res.compacted, true);
  assert.ok(res.afterTokens < before);
  assert.equal(res.messages[0].content, 'SYSTEM PROMPT');
  assert.ok(res.messages[1].content?.includes('<conversation-checkpoint>'));
  assert.ok(res.messages[1].content?.includes('<subagents>'));
  assert.ok(res.messages[1].content?.includes('CI/CD Auditor'));
  // Ensure we never start the kept tail with an orphaned tool response
  assert.notEqual(res.messages[2].role, 'tool');
});

test('compactHistory remains backward compatible and wraps checkpoint tag', () => {
  const history = Array.from({ length: 14 }, (_, i) => ({
    role: (i % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
    content: `turn ${i} `.repeat(400),
  }));
  const res = compactHistory(history, 4_000, 4);
  assert.ok(res.compactedCount > 0);
  assert.ok(res.messages[0].content.includes('<conversation-checkpoint>'));
});

test('detectModelContextWindow and provider endpoint matchers cover all major providers', () => {
  assert.equal(detectModelContextWindow('google/gemini-2.5-pro'), 1_048_576);
  assert.equal(detectModelContextWindow('gemini-1.5-pro'), 1_048_576);
  assert.equal(detectModelContextWindow('gpt-5'), 400_000);
  assert.equal(detectModelContextWindow('gpt-4.1'), 1_047_576);
  assert.equal(detectModelContextWindow('claude-sonnet-4-20250514'), 200_000);
  assert.equal(detectModelContextWindow('xai/grok-3'), 131_072);
  assert.equal(detectModelContextWindow('xai/grok-4'), 131_072);
  assert.equal(detectModelContextWindow('deepseek-chat'), 128_000);
  assert.equal(detectModelContextWindow('nvidia/nemotron-3-ultra-550b-a55b'), 1_000_000);
  assert.equal(detectModelContextWindow('nvidia/nemotron-3-nano-omni-30b-a3b-reasoning'), 262_144);
  assert.equal(detectModelContextWindow('moonshotai/kimi-k2'), 262_144);
  assert.equal(isAnthropicEndpoint('https://api.anthropic.com/v1/messages'), true);
  assert.equal(isOpenAIEndpoint('https://api.openai.com/v1/chat/completions'), true);
  assert.equal(isOpenAIEndpoint('https://integrate.api.nvidia.com/v1/chat/completions'), false);
});
