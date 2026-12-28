import type { Effort } from './settings.ts';

/**
 * Built-in model capability catalog.
 * The /models endpoint only returns ids, so capabilities are detected from
 * well-known model families. Values are conservative estimates — the UI labels
 * unknown capabilities as "—" rather than guessing. Verify against your provider.
 */
export interface ModelCapability {
  context?: number;
  reasoning: boolean;
  tools: boolean;
  image: boolean;
  pdf: boolean;
  audio: boolean;
  video: boolean;
  /** UI effort levels this model actually accepts (reasoning models only). */
  efforts: Effort[];
}

export const EFFORT_ORDER: Effort[] = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

function from(rules: Partial<ModelCapability> & { efforts?: Effort[] }): ModelCapability {
  return {
    reasoning: false,
    tools: false,
    image: false,
    pdf: false,
    audio: false,
    video: false,
    efforts: [],
    ...rules,
  };
}

const UNKNOWN: ModelCapability = from({});

function detect(modelId: string): ModelCapability | null {
  const id = modelId.toLowerCase();
  if (/gpt-5/.test(id)) {
    return from({ context: 400_000, reasoning: true, tools: true, image: true, pdf: true, efforts: [...EFFORT_ORDER] });
  }
  if (/\bo[134](-|$)/.test(id) || /o1-|o3-|o4-/.test(id)) {
    return from({ context: 200_000, reasoning: true, tools: true, image: true, efforts: ['low', 'medium', 'high'] });
  }
  if (/claude/.test(id)) {
    return from({ context: 200_000, reasoning: true, tools: true, image: true, pdf: true, efforts: ['low', 'medium', 'high'] });
  }
  if (/gemini/.test(id)) {
    return from({ context: 1_048_576, reasoning: true, tools: true, image: true, pdf: true, video: true, efforts: ['low', 'medium', 'high'] });
  }
  if (/deepseek.*(r1|reasoner)/.test(id)) {
    return from({ context: 128_000, reasoning: true, efforts: ['low', 'medium', 'high'] });
  }
  if (/deepseek/.test(id)) {
    return from({ context: 128_000, tools: true });
  }
  if (/qwen.*(thinking|qwq)/.test(id)) {
    return from({ context: 131_072, reasoning: true, tools: true, efforts: ['low', 'medium', 'high'] });
  }
  if (/qwen/.test(id)) {
    return from({ context: 131_072, tools: true, image: /vl/.test(id) });
  }
  if (/gpt-4o/.test(id)) {
    return from({ context: 128_000, tools: true, image: true, pdf: true });
  }
  if (/llama-3|llama-4|mistral|mixtral|codestral/.test(id)) {
    return from({ tools: true });
  }
  return null;
}

export function detectCapability(modelId: string): ModelCapability {
  return detect(modelId) ?? UNKNOWN;
}

/** Nearest supported effort for a model (auto-detection clamp). */
export function clampEffort(modelId: string, wanted: Effort): Effort {
  const cap = detectCapability(modelId);
  if (!cap.reasoning || cap.efforts.length === 0) return 'medium';
  if (cap.efforts.includes(wanted)) return wanted;
  const wantedIdx = EFFORT_ORDER.indexOf(wanted);
  let best: Effort = cap.efforts[0];
  let bestDist = Infinity;
  for (const e of cap.efforts) {
    const dist = Math.abs(EFFORT_ORDER.indexOf(e) - wantedIdx);
    if (dist < bestDist) {
      bestDist = dist;
      best = e;
    }
  }
  return best;
}

/** API-level reasoning_effort value for a UI effort, or undefined when unsupported. */
export function apiReasoningEffort(modelId: string, wanted: Effort): string | undefined {
  const cap = detectCapability(modelId);
  if (!cap.reasoning) return undefined;
  const effective = clampEffort(modelId, wanted);
  switch (effective) {
    case 'minimal':
    case 'low':
      return 'low';
    case 'medium':
      return 'medium';
    default:
      return 'high';
  }
}

export function slotModelForEffort(
  settings: { model: string; fastModel: string; strongModel: string },
  effort: Effort
): string {
  const base = settings.model.trim() || 'gpt-4o-mini';
  const fast = settings.fastModel.trim() || base;
  const strong = settings.strongModel.trim() || base;
  return effort === 'minimal' || effort === 'low' ? fast : effort === 'medium' ? base : strong;
}
