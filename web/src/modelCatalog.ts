import type { Effort } from './settings.ts';

/**
 * Built-in model capability catalog.
 * Many OpenAI-compatible /models endpoints only return model ids, so capabilities
 * are inferred from documented model families and explicit modality markers
 * (e.g. -vl / vision, thinking / r1 / reasoner). Unknown capabilities stay "—".
 */
export interface ModelCapability {
  context?: number;
  reasoning: boolean;
  tools: boolean;
  image: boolean;
  pdf: boolean;
  audio: boolean;
  video: boolean;
  /** UI effort levels this model accepts (reasoning models only). */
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
  const hasVision = /(-vl\b|vl-|vision|pixtral|llava|omni|multimodal)/.test(id);
  const hasReasoning = /(thinking|reasoner|reasoning|\br1\b|-r1-|qwq|magistral)/.test(id);
  const hasAudio = /(audio|omni|whisper|realtime)/.test(id);
  const hasVideo = /(video|omni)/.test(id);

  if (/gpt-5/.test(id)) {
    return from({ context: 400_000, reasoning: true, tools: true, image: true, pdf: true, efforts: [...EFFORT_ORDER] });
  }
  if (/gpt-4\.1/.test(id)) {
    return from({ context: 1_047_576, tools: true, image: true, pdf: true });
  }
  if (/\bo[134](-|$)/.test(id) || /o1-|o3-|o4-/.test(id)) {
    return from({ context: 200_000, reasoning: true, tools: true, image: true, efforts: ['low', 'medium', 'high'] });
  }
  if (/gpt-4o/.test(id)) {
    return from({ context: 128_000, tools: true, image: true, pdf: true, audio: /audio/.test(id) });
  }
  if (/claude/.test(id)) {
    return from({ context: 200_000, reasoning: true, tools: true, image: true, pdf: true, efforts: ['low', 'medium', 'high'] });
  }
  if (/gemini/.test(id)) {
    return from({
      context: 1_048_576,
      reasoning: true,
      tools: true,
      image: true,
      pdf: true,
      audio: true,
      video: true,
      efforts: ['low', 'medium', 'high'],
    });
  }
  if (/nemotron/.test(id)) {
    return from({
      context: 128_000,
      reasoning: hasReasoning || /super|ultra|nano-3|3\.5/.test(id),
      tools: true,
      image: hasVision,
      video: hasVision && /vl/.test(id),
      efforts: hasReasoning || /super|ultra|nano-3|3\.5/.test(id) ? ['low', 'medium', 'high'] : [],
    });
  }
  if (/grok/.test(id)) {
    const isReasoner = /grok-[34]|mini|think/.test(id);
    return from({
      context: 131_072,
      reasoning: isReasoner,
      tools: true,
      image: hasVision || /grok-[24]/.test(id),
      efforts: isReasoner ? ['low', 'medium', 'high'] : [],
    });
  }
  if (/deepseek.*(r1|reasoner)/.test(id)) {
    return from({ context: 128_000, reasoning: true, tools: true, efforts: ['low', 'medium', 'high'] });
  }
  if (/deepseek/.test(id)) {
    return from({ context: 128_000, reasoning: /v3\.2|thinking/.test(id), tools: true, efforts: /v3\.2|thinking/.test(id) ? ['low', 'medium', 'high'] : [] });
  }
  if (/qwen.*(thinking|qwq)/.test(id)) {
    return from({ context: 131_072, reasoning: true, tools: true, image: hasVision, efforts: ['low', 'medium', 'high'] });
  }
  if (/qwen/.test(id)) {
    return from({
      context: /qwen3/.test(id) ? 262_144 : 131_072,
      reasoning: /qwen3/.test(id),
      tools: true,
      image: hasVision,
      audio: hasAudio,
      video: hasVideo,
      efforts: /qwen3/.test(id) ? ['low', 'medium', 'high'] : [],
    });
  }
  if (/kimi|moonshot/.test(id)) {
    return from({ context: /kimi[-_]?k2|moonshot.*k2/.test(id) ? 262_144 : 131_072, reasoning: hasReasoning || /thinking|k2/.test(id), tools: true, image: hasVision, efforts: hasReasoning || /thinking|k2/.test(id) ? ['low', 'medium', 'high'] : [] });
  }
  if (/glm/.test(id)) {
    const isThink = /glm-4\.[567]|z1|thinking/.test(id);
    return from({ context: 128_000, reasoning: isThink, tools: true, image: hasVision || /4v|4\.5v/.test(id), efforts: isThink ? ['low', 'medium', 'high'] : [] });
  }
  if (/minimax/.test(id)) {
    return from({ context: 128_000, reasoning: hasReasoning || /m1|m2/.test(id), tools: true, efforts: hasReasoning || /m1|m2/.test(id) ? ['low', 'medium', 'high'] : [] });
  }
  if (/llama-4/.test(id)) {
    return from({ context: 1_000_000, tools: true, image: true });
  }
  if (/llama-3|llama3/.test(id)) {
    return from({ context: 131_072, tools: true, image: hasVision });
  }
  if (/gemma-3|gemma3/.test(id)) {
    return from({ context: 128_000, tools: true, image: true });
  }
  if (/magistral/.test(id)) {
    return from({ context: 128_000, reasoning: true, tools: true, efforts: ['low', 'medium', 'high'] });
  }
  if (/mistral|mixtral|codestral|devstral|pixtral|ministral/.test(id)) {
    return from({ context: 128_000, tools: true, image: hasVision || /pixtral/.test(id) });
  }
  if (/command-a|command-r/.test(id)) {
    return from({ context: 256_000, tools: true });
  }
  if (/phi-4/.test(id)) {
    return from({ context: 128_000, reasoning: hasReasoning || /reasoning/.test(id), tools: true, image: hasVision || /multimodal/.test(id), efforts: hasReasoning || /reasoning/.test(id) ? ['low', 'medium', 'high'] : [] });
  }
  if (hasVision || hasReasoning || hasAudio || hasVideo) {
    return from({
      reasoning: hasReasoning,
      tools: true,
      image: hasVision,
      audio: hasAudio,
      video: hasVideo,
      efforts: hasReasoning ? ['low', 'medium', 'high'] : [],
    });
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
  const base = settings.model.trim();
  const fast = settings.fastModel.trim() || base;
  const strong = settings.strongModel.trim() || base;
  return effort === 'minimal' || effort === 'low' ? fast : effort === 'medium' ? base : strong;
}
