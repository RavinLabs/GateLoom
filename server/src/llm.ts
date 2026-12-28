import type { CrossFileChain, LlmMode } from './types.js';

export function getLlmMode(): LlmMode {
  return process.env.LLM_API_KEY && process.env.LLM_API_KEY.trim().length > 0
    ? 'live_llm'
    : 'deterministic_fallback';
}

/**
 * Advisory-only LLM enhancer. Never suppresses or overrides deterministic findings.
 * Falls back cleanly to deterministic explanations when no LLM_API_KEY is set or if API errors.
 */
export async function enrichChainExplanations(chains: CrossFileChain[]): Promise<{ mode: LlmMode; chains: CrossFileChain[] }> {
  const apiKey = process.env.LLM_API_KEY?.trim();
  if (!apiKey || chains.length === 0) {
    return { mode: 'deterministic_fallback', chains };
  }

  const baseUrl = (process.env.LLM_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = process.env.LLM_MODEL ?? 'gpt-4o-mini';

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        messages: [
          {
            role: 'system',
            content:
              'You are a concise CI/CD security advisor. For each cross-file chain, add one clear sentence explaining practical impact and first review step. Never claim a system is 100% secure and never suppress findings.',
          },
          {
            role: 'user',
            content: JSON.stringify(chains.map((c) => ({ id: c.id, title: c.title, explanation: c.explanation }))),
          },
        ],
      }),
      signal: AbortSignal.timeout(12_000),
    });

    if (!res.ok) {
      return { mode: 'deterministic_fallback', chains };
    }
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const note = data.choices?.[0]?.message?.content?.trim();
    if (!note) {
      return { mode: 'deterministic_fallback', chains };
    }

    return {
      mode: 'live_llm',
      chains: chains.map((c) => ({
        ...c,
        explanation: `${c.explanation} (Advisor note: ${note.slice(0, 260)})`,
      })),
    };
  } catch {
    return { mode: 'deterministic_fallback', chains };
  }
}
