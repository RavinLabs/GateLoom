import { createHash } from 'node:crypto';
import type { ProviderConfig } from '../config.js';
import type { CrossFileChain } from '../types.js';
import { resolveProvider, type LlmProvider } from './provider.js';

export interface LlmCallRecord {
  task: string;
  provider: string;
  model: string;
  /** SHA-256 of the exact user prompt sent — makes the call reconstructable from the audit log. */
  promptHash: string;
  responseChars: number;
}

export interface AdvisorResult {
  mode: ProviderConfig['mode'];
  chains: CrossFileChain[];
  call: LlmCallRecord | null;
}

const ADVISOR_SYSTEM =
  'You are a concise CI/CD security advisor. For each cross-file chain, add one clear sentence explaining practical impact and first review step. Never claim a system is 100% secure and never suppress findings.';

/**
 * Advisory-only LLM enrichment. Never suppresses or overrides deterministic findings.
 * The call (provider, model, prompt hash, response size) is returned for the audit log,
 * so every model-visible input is reconstructable after the fact.
 */
export async function enrichChainExplanations(
  chains: CrossFileChain[],
  config: ProviderConfig,
  providerOverride?: LlmProvider
): Promise<AdvisorResult> {
  const provider = providerOverride ?? resolveProvider(config, 'advisor');
  if (config.mode === 'deterministic_fallback' || chains.length === 0) {
    return { mode: config.mode, chains, call: null };
  }

  const userPrompt = JSON.stringify(
    chains.map((c) => ({ id: c.id, title: c.title, explanation: c.explanation }))
  );
  const promptHash = createHash('sha256').update(userPrompt).digest('hex');
  const note = await provider.complete({ task: 'advisor', system: ADVISOR_SYSTEM, user: userPrompt });
  if (!note) {
    return { mode: config.mode, chains, call: null };
  }

  return {
    mode: config.mode,
    chains: chains.map((c) => ({
      ...c,
      explanation: `${c.explanation} (Advisor note: ${note.slice(0, 260)})`,
    })),
    call: {
      task: 'advisor',
      provider: provider.name,
      model: provider.model,
      promptHash,
      responseChars: note.length,
    },
  };
}
