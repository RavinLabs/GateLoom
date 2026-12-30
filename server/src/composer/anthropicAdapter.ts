/* Direct Anthropic /v1/messages wire adapter for Composer agentLoop.ts (zero proxy required). */
import { isAnthropicEndpoint } from './compact.js';

export interface OpenAiToolSchema {
  type: string;
  function: { name: string; description?: string; parameters?: Record<string, unknown> };
}

export interface OpenAiMessageLike {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }>;
  tool_call_id?: string;
}

export interface AnthropicTurnResult {
  content: string;
  reasoning: string;
  toolCalls: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }>;
  usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
}

export { isAnthropicEndpoint };

export function buildAnthropicMessagesUrl(baseUrl: string): string {
  const clean = baseUrl.replace(/\/chat\/completions\/?$/i, '').replace(/\/v1\/messages\/?$/i, '').replace(/\/$/, '');
  return clean.endsWith('/v1') ? `${clean}/messages` : `${clean}/v1/messages`;
}

export function buildAnthropicPayload(
  model: string,
  messages: OpenAiMessageLike[],
  tools: OpenAiToolSchema[],
  maxTokens = 4096,
): Record<string, unknown> {
  const systemParts: string[] = [];
  const rawTurns: Array<{ role: 'user' | 'assistant'; content: Array<Record<string, unknown>> }> = [];

  for (const m of messages) {
    if (m.role === 'system') {
      if (m.content?.trim()) systemParts.push(m.content.trim());
      continue;
    }
    if (m.role === 'tool') {
      rawTurns.push({
        role: 'user',
        content: [{ type: 'tool_result', tool_use_id: m.tool_call_id ?? 'tool-0', content: m.content ?? '' }],
      });
      continue;
    }
    if (m.role === 'assistant') {
      const blocks: Array<Record<string, unknown>> = [];
      if (m.content?.trim()) blocks.push({ type: 'text', text: m.content });
      for (const tc of m.tool_calls ?? []) {
        let input: Record<string, unknown> = {};
        try {
          input = tc.function.arguments ? (JSON.parse(tc.function.arguments) as Record<string, unknown>) : {};
        } catch {
          input = {};
        }
        blocks.push({ type: 'tool_use', id: tc.id, name: tc.function.name, input });
      }
      if (blocks.length > 0) rawTurns.push({ role: 'assistant', content: blocks });
      continue;
    }
    rawTurns.push({ role: 'user', content: [{ type: 'text', text: m.content ?? '' }] });
  }

  // Merge consecutive same-role messages to satisfy Anthropic's strict alternation rule.
  const merged: Array<{ role: 'user' | 'assistant'; content: Array<Record<string, unknown>> }> = [];
  for (const t of rawTurns) {
    if (merged.length > 0 && merged[merged.length - 1].role === t.role) {
      merged[merged.length - 1].content.push(...t.content);
    } else {
      merged.push({ role: t.role, content: [...t.content] });
    }
  }

  const anthropicTools = tools.map((t) => ({
    name: t.function.name,
    description: t.function.description ?? '',
    input_schema: t.function.parameters ?? { type: 'object', properties: {} },
  }));

  return {
    model,
    max_tokens: maxTokens,
    ...(systemParts.length > 0 ? { system: systemParts.join('\n\n') } : {}),
    messages: merged,
    ...(anthropicTools.length > 0 ? { tools: anthropicTools } : {}),
  };
}

export function parseAnthropicResponse(data: {
  content?: Array<{ type?: string; text?: string; thinking?: string; id?: string; name?: string; input?: unknown }>;
  usage?: { input_tokens?: number; output_tokens?: number };
}): AnthropicTurnResult {
  const texts: string[] = [];
  const reasonings: string[] = [];
  const toolCalls: AnthropicTurnResult['toolCalls'] = [];
  for (const block of data.content ?? []) {
    if (block.type === 'text' && block.text) texts.push(block.text);
    else if (block.type === 'thinking' && block.thinking) reasonings.push(block.thinking);
    else if (block.type === 'tool_use' && block.name) {
      toolCalls.push({
        id: block.id ?? `tu-${toolCalls.length + 1}`,
        type: 'function',
        function: { name: block.name, arguments: JSON.stringify(block.input ?? {}) },
      });
    }
  }
  const inputTokens = data.usage?.input_tokens ?? 0;
  const outputTokens = data.usage?.output_tokens ?? 0;
  return {
    content: texts.join(''),
    reasoning: reasonings.join('\n'),
    toolCalls,
    usage: data.usage
      ? { prompt_tokens: inputTokens, completion_tokens: outputTokens, total_tokens: inputTokens + outputTokens }
      : undefined,
  };
}
