import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAnthropicMessagesUrl,
  buildAnthropicPayload,
  parseAnthropicResponse,
} from '../../src/composer/anthropicAdapter.js';

test('buildAnthropicMessagesUrl normalizes Anthropic base URLs cleanly', () => {
  assert.equal(buildAnthropicMessagesUrl('https://api.anthropic.com'), 'https://api.anthropic.com/v1/messages');
  assert.equal(buildAnthropicMessagesUrl('https://api.anthropic.com/v1'), 'https://api.anthropic.com/v1/messages');
  assert.equal(buildAnthropicMessagesUrl('https://api.anthropic.com/v1/messages'), 'https://api.anthropic.com/v1/messages');
});

test('buildAnthropicPayload converts system, tool_calls, and consecutive tool results into valid alternation', () => {
  const payload = buildAnthropicPayload(
    'claude-sonnet-4-20250514',
    [
      { role: 'system', content: 'You are GateLoom.' },
      { role: 'user', content: 'Check repos' },
      {
        role: 'assistant',
        content: null,
        tool_calls: [
          { id: 't1', type: 'function', function: { name: 'gateloom_doctor', arguments: '{}' } },
          { id: 't2', type: 'function', function: { name: 'gateloom_list_scans', arguments: '{}' } },
        ],
      },
      { role: 'tool', tool_call_id: 't1', content: '{"ok":true}' },
      { role: 'tool', tool_call_id: 't2', content: '{"scans":[]}' },
    ],
    [{ type: 'function', function: { name: 'gateloom_doctor', description: 'Check runtime', parameters: { type: 'object' } } }],
  );
  assert.equal(payload.system, 'You are GateLoom.');
  const msgs = payload.messages as Array<{ role: string; content: Array<{ type: string }> }>;
  assert.equal(msgs.length, 3);
  assert.equal(msgs[0].role, 'user');
  assert.equal(msgs[1].role, 'assistant');
  assert.equal(msgs[2].role, 'user');
  assert.equal(msgs[2].content.length, 2);
  assert.equal(msgs[2].content[0].type, 'tool_result');
});

test('parseAnthropicResponse extracts thinking, text, tool_use, and usage', () => {
  const parsed = parseAnthropicResponse({
    content: [
      { type: 'thinking', thinking: 'Checking runtime first.' },
      { type: 'text', text: 'Running doctor.' },
      { type: 'tool_use', id: 'tu-99', name: 'gateloom_doctor', input: { verbose: true } },
    ],
    usage: { input_tokens: 120, output_tokens: 45 },
  });
  assert.equal(parsed.reasoning, 'Checking runtime first.');
  assert.equal(parsed.content, 'Running doctor.');
  assert.equal(parsed.toolCalls.length, 1);
  assert.equal(parsed.toolCalls[0].function.name, 'gateloom_doctor');
  assert.deepEqual(parsed.usage, { prompt_tokens: 120, completion_tokens: 45, total_tokens: 165 });
});
