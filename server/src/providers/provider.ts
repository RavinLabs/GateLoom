import type { ProviderConfig } from '../config.js';

export type LlmTask = 'advisor' | 'patch';

export interface LlmRequest {
  task: LlmTask;
  system: string;
  user: string;
}

export interface LlmProvider {
  /** Provider identifier recorded in the audit log (never contains secrets). */
  readonly name: string;
  readonly model: string;
  /** Returns assistant text, or null when unavailable/failed (caller falls back deterministically). */
  complete(request: LlmRequest): Promise<string | null>;
}

/**
 * OpenAI-compatible chat client. Works against any endpoint speaking the
 * `/chat/completions` shape (OpenAI, Azure OpenAI, OpenRouter, Groq, Together,
 * local Ollama-style servers, ...). All failures degrade to null.
 */
export function createOpenAiCompatibleProvider(config: ProviderConfig, task: LlmTask): LlmProvider {
  const model = task === 'patch' ? config.strongModel : config.fastModel;
  return {
    name: 'openai-compatible',
    model,
    async complete(request: LlmRequest): Promise<string | null> {
      // Local no-key endpoints (e.g. Ollama on localhost) are allowed; hosted providers need a key.
      const isLocal = /(^|\/\/)(localhost|127\.0\.0\.1)([:/]|$)/.test(config.baseUrl);
      if (!config.apiKey && !isLocal) return null;
      try {
        const res = await fetch(`${config.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${config.apiKey}`,
          },
          body: JSON.stringify({
            model,
            ...(config.reasoningEffort ? { reasoning_effort: config.reasoningEffort } : {}),
            temperature: 0.1,
            messages: [
              { role: 'system', content: request.system },
              { role: 'user', content: request.user },
            ],
          }),
          signal: AbortSignal.timeout(config.timeoutMs),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const text = data.choices?.[0]?.message?.content?.trim();
        return text ? text : null;
      } catch {
        return null;
      }
    },
  };
}

/** Deterministic fallback provider: never calls a network, always returns null. */
export function createDeterministicProvider(): LlmProvider {
  return {
    name: 'deterministic',
    model: 'none',
    async complete(): Promise<null> {
      return null;
    },
  };
}

export function resolveProvider(config: ProviderConfig, task: LlmTask): LlmProvider {
  return config.mode === 'live_llm'
    ? createOpenAiCompatibleProvider(config, task)
    : createDeterministicProvider();
}
