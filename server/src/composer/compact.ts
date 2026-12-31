export interface HistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface CompactedHistory {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  compactedCount: number;
}

export interface CompactableToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

export interface CompactableMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: CompactableToolCall[];
  tool_call_id?: string;
}

export type CompactionReason = 'auto' | 'overflow' | 'manual';

export interface SubagentSnapshot {
  subagentId: string;
  role: string;
  status: 'running' | 'completed' | 'failed';
  summary?: string;
}

export interface CompactionSettings {
  auto: boolean;
  /** Fraction of context window at which automatic compaction fires (clamped to 0.75..0.98). */
  triggerRatio: number;
  /** Approximate tokens of recent conversation kept verbatim beside the summary. */
  keepTokens: number;
  /** Model context window size in tokens (used for 75%-100% auto-compaction math). */
  contextWindowTokens: number;
  /** Max characters kept from any single tool result sent back into the LLM loop. */
  maxToolOutputChars: number;
}

export const COMPACTION_DEFAULTS: CompactionSettings = {
  auto: true,
  triggerRatio: 0.78,
  keepTokens: 15_000,
  contextWindowTokens: 128_000,
  maxToolOutputChars: 24_000,
};

/** After each context-overflow rejection, aim for these shares of the previous request size. */
export const SHRINK_STEPS = [0.85, 0.7, 0.5, 0.35] as const;

/** Characters kept from start and end when clipping tool outputs inside compaction transcripts. */
export const TRANSCRIPT_CLIP = 2_000;

const CHECKPOINT_TAG = '<conversation-checkpoint>';
const CHECKPOINT_END_TAG = '</conversation-checkpoint>';

export const SUMMARY_TEMPLATE = `## Objective
- [one or two brief sentences describing what the user is trying to accomplish]

## Requirements
- [constraints, preferences, requirements, and scope boundaries stated by the user, or "(none)"]

## Decisions
- [decisions already made and why, or "(none)"]

## Work State
### Completed
- [goals/checks that have been completed; otherwise "(none)"]

### Active
- [goals currently being worked on; otherwise "(none)"]

### Blocked
- [anything blocking progress, and why; otherwise "(none)"]

## Next Move
1. [ordered list of next actions, or "(none)"]

## Relevant Files
- \`[file, repo, or URL]\`: [brief reason it matters]

## Important Context
- [exact IDs, SHAs, URLs, error strings, or key metrics that cannot be lost; or "(none)"]`;

export function estimateTokens(text: string | null | undefined): number {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

export function estimateMessageTokens(msg: CompactableMessage): number {
  let chars = (msg.content ?? '').length + 12;
  if (Array.isArray(msg.tool_calls)) {
    for (const tc of msg.tool_calls) {
      chars += tc.function.name.length + tc.function.arguments.length + 16;
    }
  }
  return Math.ceil(chars / 4);
}

export function estimateMessagesTokens(messages: CompactableMessage[]): number {
  return messages.reduce((sum, m) => sum + estimateMessageTokens(m), 0);
}

/**
 * Auto-detects the approximate context window size (in tokens) for major LLM providers/models
 * so automatic 75%-98% compaction fires at the right point instead of hardcoding 128k for everything.
 */
export function detectModelContextWindow(model: string | undefined): number {
  const m = (model ?? '').trim().toLowerCase();
  if (!m) return COMPACTION_DEFAULTS.contextWindowTokens;
  if (/gemini|1m|1000k/i.test(m)) return 1_048_576;
  if (/gpt[-_]?4\.1/.test(m)) return 1_047_576;
  if (/gpt[-_]?5/.test(m)) return 400_000;
  if (/(^|\/)(o1|o3|o4)/.test(m)) return 200_000;
  if (/claude/.test(m)) return 200_000;
  if (/llama[-_]?4/.test(m)) return 1_000_000;
  if (/nemotron-3-nano-omni/.test(m)) return 262_144;
  if (/nemotron-3-nano-30b/.test(m)) return 262_144;
  if (/nemotron-3-(?:ultra|super)|nemotron-3\.5-(?:lightning|super)/.test(m)) return 1_000_000;
  if (/grok/.test(m)) return 131_072;
  if (/kimi[-_]?k2|moonshot.*k2/.test(m)) return 262_144;
  if (/kimi|moonshot/.test(m)) return 131_072;
  if (/deepseek|nemotron|gpt[-_]?4o|mistral|mixtral|codestral|devstral|pixtral|ministral|gemma|phi|glm/.test(m)) return 128_000;
  if (/llama[-_]?3/.test(m)) return 131_072;
  if (/qwen/.test(m)) {
    if (/qwen3/.test(m)) return 262_144;
    return 131_072;
  }
  if (/command-a|command-r/.test(m)) return 256_000;
  return COMPACTION_DEFAULTS.contextWindowTokens;
}

export function isAnthropicEndpoint(endpointOrBaseUrl: string): boolean {
  return /api\.anthropic\.com/i.test(endpointOrBaseUrl);
}

export function isOpenAIEndpoint(endpointOrBaseUrl: string): boolean {
  return /api\.openai\.com/i.test(endpointOrBaseUrl);
}

/** Auto-compaction threshold clamped between 75% and 98% of the context window. */
export function computeCompactionThreshold(windowTokens: number, triggerRatio = COMPACTION_DEFAULTS.triggerRatio): number {
  const safeWindow = Math.max(8_000, Math.floor(windowTokens));
  const clampedRatio = Math.min(0.98, Math.max(0.75, triggerRatio));
  return Math.floor(safeWindow * clampedRatio);
}

export function isContextOverflowError(status: number | undefined, detail: string): boolean {
  if (status === 413) return true;
  if (status !== 400 && status !== 422 && status !== undefined) return false;
  return /context[_\s-]?length|maximum context|too many tokens|token limit|prompt is too long|reduce the length|exceeds.*(context|token|window)/i.test(
    detail,
  );
}

/** Head+tail clip so neither structured headers at the top nor error tracebacks at the bottom are lost. */
export function clipToolOutputString(raw: string, maxChars = COMPACTION_DEFAULTS.maxToolOutputChars): string {
  if (raw.length <= maxChars) return raw;
  const head = Math.floor(maxChars * 0.65);
  const tail = Math.max(200, maxChars - head - 80);
  const omitted = raw.length - head - tail;
  return `${raw.slice(0, head)}\n... [truncated ${omitted} chars to protect context window] ...\n${raw.slice(raw.length - tail)}`;
}

function clipHeadTail(text: string, limit = TRANSCRIPT_CLIP): string {
  if (text.length <= limit) return text;
  const half = Math.max(120, Math.floor(limit / 2) - 24);
  return `${text.slice(0, half)} … [clipped ${text.length - half * 2} chars] … ${text.slice(text.length - half)}`;
}

export function formatSubagentsBlock(subagents: SubagentSnapshot[]): string {
  if (subagents.length === 0) return '';
  const running = subagents.filter((s) => s.status === 'running');
  const others = subagents.filter((s) => s.status !== 'running').slice(0, 10);
  const lines = [...running, ...others].slice(0, 20).map((s) => {
    const tail = s.summary ? `: ${s.summary.replace(/\s+/g, ' ').slice(0, 140)}` : '';
    return `- ${s.subagentId} (${s.role}, ${s.status})${tail}`;
  });
  return ['<subagents>', ...lines, '</subagents>'].join('\n');
}

export function formatBackgroundWorkBlock(jobs: string[]): string {
  if (jobs.length === 0) return '';
  return ['<background-work>', ...jobs.slice(0, 20).map((j) => `- ${j.replace(/\s+/g, ' ').slice(0, 200)}`), '</background-work>'].join('\n');
}

export function isCheckpointMessage(msg: CompactableMessage): boolean {
  return msg.role === 'system' && typeof msg.content === 'string' && msg.content.includes(CHECKPOINT_TAG);
}

export function extractCheckpointBody(msg: CompactableMessage): string {
  const raw = msg.content ?? '';
  const start = raw.indexOf(CHECKPOINT_TAG);
  const end = raw.indexOf(CHECKPOINT_END_TAG);
  if (start === -1) return raw.trim();
  const innerStart = start + CHECKPOINT_TAG.length;
  return (end > innerStart ? raw.slice(innerStart, end) : raw.slice(innerStart)).trim();
}

export function wrapCheckpoint(summaryMarkdown: string, subagents: SubagentSnapshot[] = [], backgroundJobs: string[] = []): string {
  const parts = [CHECKPOINT_TAG, summaryMarkdown.trim(), CHECKPOINT_END_TAG];
  const subBlock = formatSubagentsBlock(subagents);
  if (subBlock) parts.push('', subBlock);
  const bgBlock = formatBackgroundWorkBlock(backgroundJobs);
  if (bgBlock) parts.push('', bgBlock);
  return parts.join('\n');
}

export function buildStructuredSummaryPrompt(hasPreviousCheckpoint: boolean): string {
  const lead = hasPreviousCheckpoint
    ? 'Update the existing <conversation-checkpoint> into one consolidated structured summary. Newer history always takes precedence over older entries; move completed items out of Active and drop resolved errors.'
    : 'Summarize the conversation above into a structured checkpoint so another agent turn can continue seamlessly without losing exact state.';
  return [
    lead,
    `Use this exact Markdown structure (omit empty subsections only if inapplicable):\n${SUMMARY_TEMPLATE}`,
    [
      'Rules:',
      '- Keep each bullet concise and factual (single-line bullets).',
      '- Preserve exact file paths, repo slugs, branch names, PR numbers, SHAs, URLs, tool names, and error messages.',
      '- Do NOT include <conversation-checkpoint>, <subagents>, or <background-work> wrapper tags.',
      '- Do NOT call tools or continue the task. Output ONLY the Markdown summary.',
    ].join('\n'),
  ].join('\n\n');
}

/**
 * OpenCode-style progressive transcript shrinker:
 * - level 0: whole messages
 * - level 1 (OUTPUTS_CLIPPED): tool outputs clipped to TRANSCRIPT_CLIP
 * - level 2 (OUTPUTS_REMOVED): tool outputs omitted, tool args clipped
 * - level 3 (USER_ONLY): only user/checkpoint messages clipped
 * - level 4 (OMITTED): empty (forces deterministic minimal summary)
 */
export function shrinkTranscriptMessages(messages: CompactableMessage[], level: 0 | 1 | 2 | 3 | 4): CompactableMessage[] {
  if (level === 4) return [];
  const out: CompactableMessage[] = [];
  for (const msg of messages) {
    if (level === 0) {
      out.push(msg);
      continue;
    }
    if (level === 1) {
      if (msg.role === 'tool' && msg.content) {
        out.push({ ...msg, content: clipHeadTail(msg.content, TRANSCRIPT_CLIP) });
      } else {
        out.push(msg);
      }
      continue;
    }
    if (level === 2) {
      if (msg.role === 'tool') {
        out.push({ ...msg, content: '[tool output omitted during compaction]' });
      } else if (msg.role === 'assistant' && msg.tool_calls?.length) {
        out.push({
          ...msg,
          content: msg.content ? clipHeadTail(msg.content, TRANSCRIPT_CLIP) : null,
          tool_calls: msg.tool_calls.map((tc) => ({
            ...tc,
            function: { ...tc.function, arguments: clipHeadTail(tc.function.arguments, 400) },
          })),
        });
      } else {
        out.push(msg);
      }
      continue;
    }
    // level 3: USER_ONLY
    if (msg.role === 'user' || isCheckpointMessage(msg)) {
      out.push({ role: msg.role, content: clipHeadTail(msg.content ?? '', TRANSCRIPT_CLIP) });
    }
  }
  return out;
}

/** Deterministic fallback producing the exact same structured Markdown checkpoint format. */
export function buildDeterministicCheckpoint(
  older: CompactableMessage[],
  previousCheckpoint = '',
): string {
  const userReqs: string[] = [];
  const completed: string[] = [];
  const errors: string[] = [];
  const contextBits: string[] = [];

  for (const m of older) {
    if (isCheckpointMessage(m)) continue;
    const text = (m.content ?? '').replace(/\s+/g, ' ').trim();
    if (m.role === 'user' && text) {
      userReqs.push(`- ${clipHeadTail(text, 220)}`);
    } else if (m.role === 'assistant') {
      if (m.tool_calls?.length) {
        completed.push(`- Called ${m.tool_calls.map((tc) => tc.function.name).join(', ')}`);
      }
      if (text) {
        contextBits.push(`- assistant: ${clipHeadTail(text, 200)}`);
      }
    } else if (m.role === 'tool' && text) {
      if (/"error"\s*:|failed|HTTP [45]\d\d/i.test(text)) {
        errors.push(`- ${clipHeadTail(text, 180)}`);
      } else {
        completed.push(`- Tool result (${text.length} chars): ${clipHeadTail(text, 160)}`);
      }
    }
  }

  const sections: string[] = ['## Objective'];
  sections.push(userReqs.length > 0 ? userReqs[0] : '- Continue the active user request.');

  if (userReqs.length > 1) {
    sections.push('', '## Requirements', ...userReqs.slice(1, 6));
  }
  sections.push('', '## Work State', '### Completed');
  sections.push(...(completed.length > 0 ? completed.slice(-10) : ['- (none)']));
  sections.push('', '### Blocked');
  sections.push(...(errors.length > 0 ? errors.slice(-5) : ['- (none)']));

  sections.push('', '## Important Context');
  if (previousCheckpoint) {
    sections.push(`- Prior checkpoint preserved:\n${clipHeadTail(previousCheckpoint, 900)}`);
  }
  sections.push(...(contextBits.length > 0 ? contextBits.slice(-6) : ['- (none)']));

  return sections.join('\n').trim();
}

function findSafeKeepCut(bodyMessages: CompactableMessage[], keepTokens: number): number {
  let keptTokens = 0;
  let cut = bodyMessages.length;
  for (let i = bodyMessages.length - 1; i >= 0; i--) {
    const t = estimateMessageTokens(bodyMessages[i]);
    if (cut < bodyMessages.length && keptTokens + t > keepTokens) break;
    keptTokens += t;
    cut = i;
  }
  // Never split an assistant(tool_calls) message from its following tool response messages.
  while (cut > 0 && bodyMessages[cut]?.role === 'tool') {
    cut -= 1;
  }
  return cut;
}

export interface InLoopCompactionOptions {
  reason: CompactionReason;
  settings?: Partial<CompactionSettings>;
  /** Target token budget when compacting due to overflow. */
  targetBudgetTokens?: number;
  subagents?: SubagentSnapshot[];
  backgroundJobs?: string[];
  /** Optional LLM summarizer endpoint config; falls back cleanly to deterministic checkpoint. */
  llm?: {
    endpoint: string;
    headers: Record<string, string>;
    model: string;
    signal?: AbortSignal;
  };
}

export interface InLoopCompactionResult {
  compacted: boolean;
  count: number;
  beforeTokens: number;
  afterTokens: number;
  summary: string;
  mode: 'llm' | 'deterministic';
  messages: CompactableMessage[];
}

async function callAnthropicSummary(
  shrunk: CompactableMessage[],
  prompt: string,
  llm: NonNullable<InLoopCompactionOptions['llm']>,
): Promise<string | null> {
  const base = llm.endpoint.replace(/\/chat\/completions\/?$/i, '').replace(/\/v1\/messages\/?$/i, '').replace(/\/$/, '');
  const url = base.endsWith('/v1') ? `${base}/messages` : `${base}/v1/messages`;
  const auth = llm.headers.authorization ?? '';
  const apiKey = auth.replace(/^Bearer\s+/i, '').trim();
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'anthropic-version': '2023-06-01',
    ...(apiKey ? { 'x-api-key': apiKey } : {}),
  };
  const turns: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  for (const m of shrunk) {
    const text = (m.content ?? '').trim();
    if (!text) continue;
    const role: 'user' | 'assistant' = m.role === 'assistant' ? 'assistant' : 'user';
    if (turns.length > 0 && turns[turns.length - 1].role === role) {
      turns[turns.length - 1].content += `\n\n${text}`;
    } else {
      turns.push({ role, content: text });
    }
  }
  if (turns.length > 0 && turns[turns.length - 1].role === 'user') {
    turns[turns.length - 1].content += `\n\n${prompt}`;
  } else {
    turns.push({ role: 'user', content: prompt });
  }
  const res = await fetch(url, {
    method: 'POST',
    headers,
    signal: llm.signal ?? AbortSignal.timeout(25_000),
    body: JSON.stringify({
      model: llm.model,
      max_tokens: 2048,
      system: 'You are a concise technical session-checkpoint summarizer.',
      messages: turns,
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { content?: Array<{ type?: string; text?: string }> };
  return (data.content ?? []).filter((b) => b.type === 'text' && b.text).map((b) => b.text).join('\n').trim() || null;
}

/**
 * Attempts OpenAI Responses API native encrypted compaction (`POST /v1/responses/compact`).
 * Returns the opaque encrypted item summary when supported; returns null cleanly otherwise
 * so the caller falls back to structured summary compaction without erroring.
 */
export async function callOpenAIResponsesCompact(
  transcript: CompactableMessage[],
  llm: NonNullable<InLoopCompactionOptions['llm']>,
): Promise<string | null> {
  if (!isOpenAIEndpoint(llm.endpoint)) return null;
  const url = llm.endpoint.replace(/\/chat\/completions\/?$/i, '/responses/compact');
  if (url === llm.endpoint) return null;
  try {
    const input = transcript
      .filter((m) => typeof m.content === 'string' && m.content.trim().length > 0)
      .map((m) => ({
        role: m.role === 'tool' ? 'user' : m.role,
        content: m.content ?? '',
      }));
    const res = await fetch(url, {
      method: 'POST',
      headers: llm.headers,
      signal: llm.signal ?? AbortSignal.timeout(25_000),
      body: JSON.stringify({ model: llm.model, input }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      output?: Array<{ type?: string; encrypted_content?: string; summary?: unknown }>;
    };
    const compactionItem = (data.output ?? []).find((item) => item.type === 'compaction' && item.encrypted_content);
    if (!compactionItem?.encrypted_content) return null;
    return `## Objective\n- Native OpenAI Responses encrypted compaction checkpoint stored (${compactionItem.encrypted_content.length} chars).\n\n## Important Context\n- encrypted_checkpoint_sha_prefix: ${compactionItem.encrypted_content.slice(0, 24)}…`;
  } catch {
    return null;
  }
}

async function callSummaryLlm(
  transcript: CompactableMessage[],
  hasPreviousCheckpoint: boolean,
  llm: NonNullable<InLoopCompactionOptions['llm']>,
): Promise<string | null> {
  if (isOpenAIEndpoint(llm.endpoint)) {
    const native = await callOpenAIResponsesCompact(transcript, llm);
    if (native) return native;
  }
  const prompt = buildStructuredSummaryPrompt(hasPreviousCheckpoint);
  for (const level of [1, 2, 3] as const) {
    const shrunk = shrinkTranscriptMessages(transcript, level);
    if (shrunk.length === 0) return null;
    try {
      let text = '';
      if (isAnthropicEndpoint(llm.endpoint)) {
        text = (await callAnthropicSummary(shrunk, prompt, llm)) ?? '';
      } else {
        const res = await fetch(llm.endpoint, {
          method: 'POST',
          headers: llm.headers,
          signal: llm.signal ?? AbortSignal.timeout(25_000),
          body: JSON.stringify({
            model: llm.model,
            temperature: 0.1,
            messages: [
              { role: 'system', content: 'You are a concise technical session-checkpoint summarizer.' },
              ...shrunk,
              { role: 'user', content: prompt },
            ],
          }),
        });
        if (!res.ok) continue;
        const data = (await res.json()) as { choices?: Array<{ message?: { content?: string | null } }> };
        text = data.choices?.[0]?.message?.content?.trim() ?? '';
      }
      if (text && /##\s+(Objective|Work State|Next Move|Important Context)/i.test(text)) {
        return text;
      }
    } catch {
      if (llm.signal?.aborted) return null;
      continue;
    }
  }
  return null;
}

/**
 * OpenCode-style in-loop compaction:
 * - Preserves `messages[0]` (system prompt)
 * - Keeps the most recent valid exchange tail up to `keepTokens` (never splits tool_calls/tool pairs)
 * - Updates any existing `<conversation-checkpoint>` cleanly
 * - Preserves `<subagents>` and `<background-work>` metadata
 */
export async function compactInLoopMessages(
  messages: CompactableMessage[],
  opts: InLoopCompactionOptions,
): Promise<InLoopCompactionResult> {
  const cfg: CompactionSettings = { ...COMPACTION_DEFAULTS, ...(opts.settings ?? {}) };
  const beforeTokens = estimateMessagesTokens(messages);
  if (messages.length <= 2) {
    return { compacted: false, count: 0, beforeTokens, afterTokens: beforeTokens, summary: '', mode: 'deterministic', messages };
  }

  const systemHead = messages[0]?.role === 'system' && !isCheckpointMessage(messages[0]) ? [messages[0]] : [];
  const rest = systemHead.length > 0 ? messages.slice(1) : messages;
  const effectiveKeep =
    opts.reason === 'overflow'
      ? Math.max(1_200, Math.floor((opts.targetBudgetTokens ?? Math.floor(beforeTokens * SHRINK_STEPS[0])) * 0.25))
      : cfg.keepTokens;

  let cut = findSafeKeepCut(rest, effectiveKeep);
  // Force progress on manual/overflow compaction even if recent tail is large.
  if (cut <= 0 && (opts.reason === 'manual' || opts.reason === 'overflow') && rest.length > 2) {
    cut = Math.max(1, rest.length - 2);
    while (cut > 0 && rest[cut]?.role === 'tool') cut -= 1;
  }
  if (cut <= 0) {
    return { compacted: false, count: 0, beforeTokens, afterTokens: beforeTokens, summary: '', mode: 'deterministic', messages };
  }

  const older = rest.slice(0, cut);
  const recent = rest.slice(cut);
  const priorCheckpointMsg = older.find(isCheckpointMessage);
  const previousCheckpoint = priorCheckpointMsg ? extractCheckpointBody(priorCheckpointMsg) : '';

  let mode: 'llm' | 'deterministic' = 'deterministic';
  let summary = '';
  if (opts.llm && !opts.llm.signal?.aborted) {
    const llmSummary = await callSummaryLlm(older, Boolean(previousCheckpoint), opts.llm);
    if (llmSummary) {
      summary = llmSummary;
      mode = 'llm';
    }
  }
  if (!summary) {
    summary = buildDeterministicCheckpoint(older, previousCheckpoint);
    mode = 'deterministic';
  }

  const checkpointMsg: CompactableMessage = {
    role: 'system',
    content: wrapCheckpoint(summary, opts.subagents ?? [], opts.backgroundJobs ?? []),
  };
  const nextMessages = [...systemHead, checkpointMsg, ...recent];
  const afterTokens = estimateMessagesTokens(nextMessages);
  const count = older.filter((m) => !isCheckpointMessage(m)).length;

  return {
    compacted: true,
    count,
    beforeTokens,
    afterTokens,
    summary,
    mode,
    messages: nextMessages,
  };
}

/**
 * Deterministic context-window auto-compaction for prior chat history (backward compatible).
 * Keeps recent turns verbatim and summarizes older turns into a single compact checkpoint block
 * when the total character budget exceeds `maxChars`.
 */
export function compactHistory(
  history: HistoryTurn[],
  maxChars = 16_000,
  keepLast = 8,
): CompactedHistory {
  const totalChars = history.reduce((sum, m) => sum + m.content.length, 0);
  if (totalChars <= maxChars || history.length <= keepLast) {
    return { messages: history, compactedCount: 0 };
  }

  const cut = Math.max(1, history.length - keepLast);
  const older = history.slice(0, cut);
  const recent = history.slice(cut);

  const summaryLines = older.map((m) => {
    const oneLine = m.content.replace(/\s+/g, ' ').trim();
    const clipped = oneLine.length > 160 ? `${oneLine.slice(0, 160)}…` : oneLine;
    return `- ${m.role}: ${clipped}`;
  });
  const summaryBudget = Math.max(600, Math.floor(maxChars * 0.25));
  let body = summaryLines.join('\n');
  if (body.length > summaryBudget) {
    body = `${body.slice(0, summaryBudget)}\n- …(${older.length} earlier turn(s) compacted)`;
  }

  return {
    compactedCount: older.length,
    messages: [
      {
        role: 'system',
        content: wrapCheckpoint(`## Objective\n- Earlier conversation summary (${older.length} turn(s) auto-compacted)\n\n## Important Context\n${body}`),
      },
      ...recent,
    ],
  };
}
