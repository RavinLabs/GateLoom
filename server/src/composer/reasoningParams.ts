import type { ReasoningControl } from '../config.js';

/** Adds only the model's supported reasoning fields to an OpenAI-style request body. */
export function withReasoningParams(
  body: Record<string, unknown>,
  control: ReasoningControl | undefined,
  effort: string | undefined,
  useAnthropicMessagesApi = false,
): Record<string, unknown> {
  if (!control || !effort) return body;
  const next = { ...body };
  if (control === 'reasoning_effort') {
    next.reasoning_effort = effort;
    return next;
  }
  if (control === 'reasoning') {
    if (useAnthropicMessagesApi) {
      next.output_config = { effort };
    } else {
      next.reasoning = { effort };
    }
    return next;
  }

  const enabled = effort !== 'none';
  next.chat_template_kwargs = { enable_thinking: enabled };
  if (enabled) {
    const budgets: Record<string, number> = { low: 512, medium: 1_024, high: 2_048, xhigh: 3_072, max: 3_072 };
    const budget = budgets[effort] ?? 1_024;
    next.thinking_token_budget = budget;
    next.max_tokens = Math.max(typeof next.max_tokens === 'number' ? next.max_tokens : 0, budget + 1_024, 4_096);
  }
  return next;
}
