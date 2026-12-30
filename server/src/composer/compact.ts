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

async function callSummaryLlm(
  transcript: CompactableMessage[],
  hasPreviousCheckpoint: boolean,
  llm: NonNullable<InLoopCompactionOptions['llm']>,
): Promise<string | null> {
  const prompt = buildStructuredSummaryPrompt(hasPreviousCheckpoint);
  for (const level of [1, 2, 3] as const) {
    const shrunk = shrinkTranscriptMessages(transcript, level);
    if (shrunk.length === 0) return null;
    try {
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
      const text = data.choices?.[0]?.message?.content?.trim() ?? '';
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
        content: wrapCheckpoint(`## Objective\n- Earlier conversation summary (${older.length} turn(s) compacted)\n\n## Important Context\n${body}`),
      },
      ...recent,
    ],
  };
}
