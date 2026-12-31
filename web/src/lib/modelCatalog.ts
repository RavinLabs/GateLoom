import type { DiscoveredModel, ReasoningControl } from '../api/apiTypes.ts';
import type { Effort } from './settings.ts';

/** Built-in estimates used only when a provider's model list omits a field. */
export interface ModelCapability {
  context?: number;
  maxOutputTokens?: number;
  reasoning: boolean;
  reasoningControl?: ReasoningControl;
  efforts: Effort[];
  tools: boolean;
  image: boolean;
  pdf: boolean;
  audio: boolean;
  video: boolean;
}
export interface ResolvedModelCapability extends ModelCapability {
  contextSource: 'provider-reported' | 'runtime-learned' | 'model catalog' | 'undisclosed';
  reasoningSource: 'provider-reported' | 'model catalog' | 'undisclosed';
  toolsSource: 'provider-reported' | 'model catalog' | 'undisclosed';
}

export const EFFORT_ORDER: Effort[] = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

function from(rules: Partial<ModelCapability> & { efforts?: Effort[] }): ModelCapability {
  return {
    reasoning: false,
    efforts: [],
    tools: false,
    image: false,
    pdf: false,
    audio: false,
    video: false,
    ...rules,
  };
}

const UNKNOWN = from({});

function detect(modelId: string): ModelCapability | null {
  const id = modelId.toLowerCase();
  const hasVision = /(-vl\b|vl-|vision|pixtral|llava|omni|multimodal)/.test(id);
  const hasReasoning = /(thinking|reasoner|reasoning|\br1\b|-r1-|qwq|magistral)/.test(id);
  const hasAudio = /(audio|omni|whisper|realtime)/.test(id);
  const hasVideo = /(video|omni)/.test(id);

  if (/gpt-5/.test(id)) {
    return from({ context: 400_000, reasoning: true, reasoningControl: 'reasoning_effort', tools: true, image: true, pdf: true, efforts: ['minimal', 'low', 'medium', 'high', 'xhigh'] });
  }
  if (/gpt-4\.1/.test(id)) {
    return from({ context: 1_047_576, tools: true, image: true, pdf: true });
  }
  if (/\bo[134](-|$)/.test(id) || /o1-|o3-|o4-/.test(id)) {
    return from({ context: 200_000, reasoning: true, reasoningControl: 'reasoning_effort', tools: true, image: true, efforts: ['low', 'medium', 'high'] });
  }
  if (/gpt-4o/.test(id)) {
    return from({ context: 128_000, tools: true, image: true, pdf: true, audio: /audio/.test(id) });
  }
  if (/claude/.test(id)) {
    const effortControl = /claude-(?:opus|sonnet|haiku)-(?:4[.-][5-9]|5(?:[.-]\d+)?)/.test(id);
    return from({ context: 200_000, reasoning: true, reasoningControl: effortControl ? 'reasoning' : undefined, tools: true, image: true, pdf: true, efforts: effortControl ? ['low', 'medium', 'high', 'xhigh', 'max'] : [] });
  }
  if (/gemini/.test(id)) {
    return from({ context: 1_048_576, reasoning: true, tools: true, image: true, pdf: true, audio: true, video: true });
  }
  if (/nemotron/.test(id)) {
    const nanoOmni = /nemotron-3-nano-omni/.test(id);
    const nano = /nemotron-3-nano-30b/.test(id);
    const ultra = /nemotron-3-ultra/.test(id);
    const longContext = /nemotron-3-(?:ultra|super)|nemotron-3\.5-(?:lightning|super)/.test(id);
    const hasReasoningMode = hasReasoning || /super|ultra|nano-3|3\.5/.test(id);
    return from({
      context: nanoOmni || nano ? 262_144 : longContext ? 1_000_000 : 128_000,
      reasoning: hasReasoningMode,
      reasoningControl: nanoOmni ? 'thinking_toggle' : ultra ? 'reasoning_effort' : undefined,
      tools: true,
      image: nanoOmni || hasVision,
      audio: nanoOmni || hasAudio,
      video: nanoOmni || (hasVision && /vl/.test(id)),
      efforts: nanoOmni ? ['none', 'low', 'medium', 'high', 'xhigh', 'max'] : ultra ? ['none', 'medium', 'high'] : [],
    });
  }
  if (/grok/.test(id)) {
    const isReasoner = /grok-[34]|mini|think/.test(id);
    return from({ context: 131_072, reasoning: isReasoner, reasoningControl: isReasoner ? 'reasoning_effort' : undefined, tools: true, image: hasVision || /grok-[24]/.test(id), efforts: isReasoner ? ['low', 'medium', 'high', 'xhigh', 'max'] : [] });
  }
  if (/deepseek.*(r1|reasoner)/.test(id)) {
    return from({ context: 128_000, reasoning: true, tools: true });
  }
  if (/deepseek/.test(id)) {
    return from({ context: 128_000, reasoning: /v3\.2|thinking/.test(id), tools: true });
  }
  if (/qwen.*(thinking|qwq)/.test(id)) {
    return from({ context: 131_072, reasoning: true, tools: true, image: hasVision });
  }
  if (/qwen/.test(id)) {
    return from({ context: /qwen3/.test(id) ? 262_144 : 131_072, reasoning: /qwen3/.test(id), tools: true, image: hasVision, audio: hasAudio, video: hasVideo });
  }
  if (/kimi|moonshot/.test(id)) {
    const reasoner = hasReasoning || /thinking|k2/.test(id);
    return from({ context: /kimi[-_]?k2|moonshot.*k2/.test(id) ? 262_144 : 131_072, reasoning: reasoner, tools: true, image: hasVision });
  }
  if (/glm/.test(id)) {
    const isThink = /glm-4\.[567]|z1|thinking/.test(id);
    return from({ context: 128_000, reasoning: isThink, tools: true, image: hasVision || /4v|4\.5v/.test(id) });
  }
  if (/minimax/.test(id)) {
    return from({ context: 128_000, reasoning: hasReasoning || /m1|m2/.test(id), tools: true });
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
    return from({ context: 128_000, reasoning: true, tools: true });
  }
  if (/mistral|mixtral|codestral|devstral|pixtral|ministral/.test(id)) {
    return from({ context: 128_000, tools: true, image: hasVision || /pixtral/.test(id) });
  }
  if (/command-a|command-r/.test(id)) {
    return from({ context: 256_000, tools: true });
  }
  if (/phi-4/.test(id)) {
    const reasoning = hasReasoning || /reasoning/.test(id);
    return from({ context: 128_000, reasoning, tools: true, image: hasVision || /multimodal/.test(id) });
  }
  if (hasVision || hasReasoning || hasAudio || hasVideo) {
    return from({ reasoning: hasReasoning, tools: true, image: hasVision, audio: hasAudio, video: hasVideo });
  }
  return null;
}

export function detectCapability(modelId: string): ModelCapability {
  return detect(modelId) ?? UNKNOWN;
}

function supportedEfforts(metadata?: DiscoveredModel): Effort[] | undefined {
  const raw = metadata?.reasoning?.supportedEfforts;
  if (!raw) return undefined;
  const allowed = new Set<Effort>(EFFORT_ORDER);
  const efforts = raw.map((value) => value.toLowerCase()).filter((value): value is Effort => allowed.has(value as Effort));
  return [...new Set(metadata?.reasoning?.mandatory ? efforts.filter((effort) => effort !== 'none') : efforts)];
}

function modalitiesHave(modalities: string[] | undefined, terms: string[]): boolean | undefined {
  if (!modalities) return undefined;
  return modalities.some((value) => terms.includes(value.toLowerCase()));
}

/** Provider fields override catalog guesses one capability at a time. */
export function resolveModelCapability(modelId: string, metadata?: DiscoveredModel): ResolvedModelCapability {
  const catalog = detectCapability(modelId);
  const matching = metadata?.id === modelId ? metadata : undefined;
  const params = matching?.supportedParameters?.map((value) => value.toLowerCase());
  const reasoningMetadata = matching?.reasoning;
  const providerReasoning = reasoningMetadata?.enabled === true || Boolean(
    (reasoningMetadata && (reasoningMetadata.supportedEfforts || reasoningMetadata.mandatory !== undefined || reasoningMetadata.defaultEnabled !== undefined)) ||
    params?.some((value) => ['reasoning', 'reasoning_effort'].includes(value)),
  );
  const providerTools = matching?.tools ?? (params
    ? params.some((parameter) => ['tools', 'tool_choice', 'function_calling', 'functions'].includes(parameter))
    : undefined);
  const input = matching?.inputModalities;
  const output = matching?.outputModalities;
  const fileInput = modalitiesHave(input, ['file', 'document']);
  const reasoningControl: ReasoningControl | undefined = params?.includes('reasoning_effort')
    ? 'reasoning_effort'
    : params?.includes('reasoning') || matching?.reasoning
      ? 'reasoning'
      : catalog.reasoningControl;
  const reportedEfforts = supportedEfforts(matching);
  const reasoning = reasoningMetadata?.enabled === false ? false : providerReasoning || catalog.reasoning;
  return {
    ...catalog,
    ...(matching?.contextWindowTokens ? { context: matching.contextWindowTokens } : {}),
    ...(matching?.maxOutputTokens ? { maxOutputTokens: matching.maxOutputTokens } : {}),
    reasoning,
    reasoningControl: reasoning ? reasoningControl : undefined,
    ...(reportedEfforts
      ? { efforts: reportedEfforts }
      : matching?.reasoning || params?.includes('reasoning')
        ? { efforts: [] }
        : reasoningControl
          ? {}
          : { efforts: [] }),
    ...(input || output
      ? {
          image: Boolean(input?.includes('image') || output?.includes('image')),
          pdf: Boolean(fileInput || input?.includes('pdf') || input?.includes('document')),
          audio: Boolean(input?.includes('audio') || output?.includes('audio') || output?.includes('speech')),
          video: Boolean(input?.includes('video') || output?.includes('video')),
        }
      : {}),
    ...(providerTools !== undefined ? { tools: providerTools } : {}),
    contextSource:
      matching?.contextWindowSource === 'runtime-learned'
        ? 'runtime-learned'
        : matching?.contextWindowSource === 'catalog'
          ? 'model catalog'
          : matching?.contextWindowTokens
            ? 'provider-reported'
            : catalog.context
              ? 'model catalog'
              : 'undisclosed',
    reasoningSource:
      matching?.reasoningSource === 'catalog'
        ? 'model catalog'
        : providerReasoning
          ? 'provider-reported'
          : catalog.reasoning
            ? 'model catalog'
            : 'undisclosed',
    toolsSource: providerTools !== undefined ? 'provider-reported' : catalog.tools ? 'model catalog' : 'undisclosed',
  };
}

/** Nearest supported effort for a model; models with fixed reasoning have no effort selector. */
export function clampEffort(modelId: string, wanted: Effort, metadata?: DiscoveredModel): Effort {
  const cap = resolveModelCapability(modelId, metadata);
  if (!cap.reasoning || !cap.reasoningControl || cap.efforts.length === 0) return 'medium';
  if (cap.efforts.includes(wanted)) return wanted;
  const wantedIdx = EFFORT_ORDER.indexOf(wanted);
  let best: Effort = cap.efforts[0];
  let bestDist = Infinity;
  for (const effort of cap.efforts) {
    const dist = Math.abs(EFFORT_ORDER.indexOf(effort) - wantedIdx);
    if (dist < bestDist) {
      bestDist = dist;
      best = effort;
    }
  }
  return best;
}

/** Maps UI effort to the request value supported by the selected model/provider. */
export function apiReasoningEffort(modelId: string, wanted: Effort, metadata?: DiscoveredModel): string | undefined {
  const cap = resolveModelCapability(modelId, metadata);
  if (!cap.reasoningControl || !cap.reasoning || cap.efforts.length === 0) return undefined;
  const effort = clampEffort(modelId, wanted, metadata);
  if (/gpt-5/.test(modelId.toLowerCase())) {
    if (effort === 'minimal') return 'low';
    if (effort === 'xhigh' || effort === 'max') return 'high';
  }
  return effort;
}

export function slotModelForEffort(
  settings: { model: string; fastModel: string; strongModel: string },
  effort: Effort,
): string {
  const base = settings.model.trim();
  const fast = settings.fastModel.trim() || base;
  const strong = settings.strongModel.trim() || base;
  return effort === 'none' || effort === 'minimal' || effort === 'low'
    ? fast
    : effort === 'medium'
      ? base
      : strong;
}
