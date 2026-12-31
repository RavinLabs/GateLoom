import type { ProviderConfig } from '../config.js';
import type { RunStore } from '../core/store.js';
import type { ScanRun } from '../types.js';
import { AGENT_TOOL_SCHEMAS, execAgentTool, type WorkspaceContext } from './agentTools.js';
import type { ComposerFileChange } from './fileDiff.js';
import {
  COMPACTION_DEFAULTS,
  SHRINK_STEPS,
  compactHistory,
  compactInLoopMessages,
  computeCompactionThreshold,
  detectModelContextWindow,
  estimateMessagesTokens,
  estimateTokens,
  isContextOverflowError,
  type CompactionReason,
  type CompactionSettings,
  type SubagentSnapshot,
} from './compact.js';
import {
  buildAnthropicMessagesUrl,
  buildAnthropicPayload,
  isAnthropicEndpoint,
  parseAnthropicResponse,
  readAnthropicSseStep,
} from './anthropicAdapter.js';
import { truncateToolOutput } from './toolOutput.js';
import { withReasoningParams } from './reasoningParams.js';
import {
  getLearnedRuntimeLimit,
  parseRuntimeContextLimitFromError,
  recordLearnedRuntimeLimit,
} from '../llm/modelMetadataCatalog.js';
import { requestPermission, shouldRequestPermission, type ApprovalMode, type PermissionRequestEvent } from './permissions.js';
import { requestUserQuestion, type QuestionRequestEvent } from './userQuestions.js';

export type ComposerStepStatus = 'pending' | 'in_progress' | 'done' | 'failed' | 'skipped';

export interface ComposerStepItem {
  title: string;
  status: ComposerStepStatus;
}

export interface ComposerToolCallRecord {
  id?: string;
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
  durationMs: number;
  summary: string;
  fileChange?: ComposerFileChange;
  cwd?: string;
  exitCode?: number;
}

export interface AgentUsage {
  promptTokens: number;
  completionTokens: number;
  reasoningTokens: number;
  totalTokens: number;
  steps: number;
}

export interface AgentContextSnapshot {
  requestId: string;
  sessionId?: string;
  model: string;
  contextWindowTokens: number;
  compactionThresholdTokens: number;
  estimatedPromptTokens: number;
  systemTokens: number;
  conversationTokens: number;
  toolSchemaTokens: number;
  toolOutputTokens: number;
  providerPromptTokens?: number;
  providerCompletionTokens?: number;
  usage: AgentUsage;
  status: 'estimated' | 'measured';
}

export type AgentStreamEvent =
  | { type: 'agent_start'; agentId: string; parentAgentId?: string; depth: number }
  | { type: 'reasoning'; delta: string }
  | { type: 'text'; delta: string }
  | { type: 'tool_start'; id: string; name: string; args: Record<string, unknown> }
  | { type: 'tool_output'; id: string; chunk: string }
  | { type: 'tool_done'; call: ComposerToolCallRecord }
  | PermissionRequestEvent
  | QuestionRequestEvent
  | { type: 'compacted'; count: number }
  | { type: 'compaction_started'; reason: CompactionReason; beforeTokens: number; thresholdTokens: number }
  | {
      type: 'compaction_ended';
      reason: CompactionReason;
      count: number;
      beforeTokens: number;
      afterTokens: number;
      summary: string;
      mode: 'llm' | 'deterministic';
    }
  | { type: 'compaction_failed'; reason: CompactionReason; error: string }
  | { type: 'steps'; steps: ComposerStepItem[] }
  | { type: 'scan'; scan: ScanRun }
  | { type: 'usage'; usage: AgentUsage }
  | { type: 'context'; snapshot: AgentContextSnapshot }
  | { type: 'subagent_start'; subagentId: string; parentAgentId?: string; role: string; task: string }
  | { type: 'subagent_reasoning'; subagentId: string; role: string; delta: string }
  | { type: 'subagent_tool_start'; subagentId: string; role: string; id: string; name: string; args: Record<string, unknown> }
  | { type: 'subagent_tool_output'; subagentId: string; role: string; id: string; chunk: string }
  | { type: 'subagent_tool_done'; subagentId: string; role: string; call: ComposerToolCallRecord }
  | {
      type: 'subagent_done';
      subagentId: string;
      parentAgentId?: string;
      role: string;
      ok: boolean;
      durationMs: number;
      summary: string;
      report: string;
      toolCalls: ComposerToolCallRecord[];
      usage: AgentUsage;
    };

export interface AgentLoopResult {
  agentId?: string;
  parentAgentId?: string;
  reply: string;
  reasoning: string;
  toolCalls: ComposerToolCallRecord[];
  usage: AgentUsage;
  scan?: ScanRun;
}

export interface AgentLoopDeps {
  store: RunStore;
  providerConfig: ProviderConfig;
  sessionId?: string;
  githubToken?: string;
  githubInstallationId?: string;
  tenantId?: string;
  localPathsAllowed?: boolean;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  workspaceContext?: WorkspaceContext;
  requirePermissions?: boolean;
  approvalMode?: ApprovalMode;
  maxRounds?: number;
  depth?: number;
  agentId?: string;
  parentAgentId?: string;
  compaction?: Partial<CompactionSettings>;
  signal?: AbortSignal;
  onEvent?: (ev: AgentStreamEvent) => void;
  /** Optional child runner override for testing parallel subagent delegation cleanly. */
  subagentRunner?: (task: string, childDeps: AgentLoopDeps) => Promise<AgentLoopResult | null>;
  /** Optional tool executor override for testing parallel tool execution cleanly. */
  toolExecutor?: typeof execAgentTool;
  /** Optional callback receiving the real upstream LLM error detail before returning null. */
  onError?: (err: { status?: number; model: string; detail: string }) => void;
}

import { OPENUI_LANG_SYSTEM_PROMPT } from './openUiPrompt.js';

const BASE_AGENT_PROMPT = [
  'You are GateLoom, an autonomous engineering & security agent for universal 8-category cross-file risk verification (CI/CD, Containers, Kubernetes/Helm, IaC/Terraform, Serverless/Edge, Packages, Secrets/Headers, Governance).',
  'You decide autonomously which tools to call, in what order, and how many steps are needed to fulfill the user request.',
  'Stay strictly focused on what the user actually asked. NEVER invoke unrelated example repos, packages, or URLs (such as GateLoom, chalk, or owasp.org) unless the user asked for them.',
  'Once you have the actual data needed to answer, stop calling tools and respond clearly.',
  'To commit or update a file in a GitHub repository (including an EMPTY repository with 0 commits/branches), call `gateloom_github_commit_file` directly — GitHub Contents API (PUT /contents/{path}) supports initializing empty repos. Never repeat stale assumptions from earlier turns claiming empty repos cannot be committed via API.',
  'Never invent scan results, file contents, SHAs, digests, or command outputs. If a tool returns an error or invalid-JSON notice, inspect the error and adjust.',
  'Keep final answers crisp, accurate, and grounded in actual tool output.',
].join('\n');

const EMBEDDED_DATA_URL_RE = /data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=\r\n]{200,}/gi;

export function sanitizeToolOutputForLlm(val: unknown): unknown {
  if (typeof val === 'string') {
    let cleaned = val;
    if (EMBEDDED_DATA_URL_RE.test(cleaned)) {
      cleaned = cleaned.replace(EMBEDDED_DATA_URL_RE, (m) => `[omitted inline image data URL: ${m.length} chars]`);
    }
    if (cleaned.length > 2000 && /^[A-Za-z0-9+/=\r\n]{2000,}$/.test(cleaned)) {
      return `[omitted binary/base64 payload: ${cleaned.length} chars]`;
    }
    return cleaned;
  }
  if (Array.isArray(val)) return val.map(sanitizeToolOutputForLlm);
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (typeof v === 'string' && v.length > 2000 && /base64|dataurl|screenshot|png|jpeg/i.test(k)) {
        out[k] = `[omitted ${k}: ${v.length} chars]`;
      } else {
        out[k] = sanitizeToolOutputForLlm(v);
      }
    }
    return out;
  }
  return val;
}

export const SYSTEM_PROMPT = [BASE_AGENT_PROMPT, '', OPENUI_LANG_SYSTEM_PROMPT].join('\n');

interface ChatToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: ChatToolCall[];
  tool_call_id?: string;
}

interface RawUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  completion_tokens_details?: { reasoning_tokens?: number };
}

function toolSignature(calls: ChatToolCall[]): string {
  return calls
    .map((tc) => `${tc.function.name}:${tc.function.arguments || '{}'}`)
    .sort()
    .join('|');
}

function summarizeCompletedTools(toolCalls: ComposerToolCallRecord[], reason: string): string {
  const lines = toolCalls.map(
    (tc) => `- **${tc.name}** (${tc.ok ? 'ok' : 'err'}, ${tc.durationMs}ms): ${tc.summary || 'done'}`,
  );
  return [`Completed ${toolCalls.length} tool call(s), but final synthesis stopped early (${reason}).`, ...lines].join('\n');
}

function addUsage(acc: AgentUsage, raw?: RawUsage) {
  acc.steps += 1;
  if (!raw) return;
  acc.promptTokens += raw.prompt_tokens ?? 0;
  acc.completionTokens += raw.completion_tokens ?? 0;
  acc.reasoningTokens += raw.completion_tokens_details?.reasoning_tokens ?? 0;
  acc.totalTokens += raw.total_tokens ?? (raw.prompt_tokens ?? 0) + (raw.completion_tokens ?? 0);
}

/** Reads an OpenAI-compatible SSE stream into a single assistant step while emitting live deltas. */
async function readSseStep(
  res: Response,
  emit: (ev: AgentStreamEvent) => void
): Promise<{ content: string; reasoning: string; toolCalls: ChatToolCall[]; usage?: RawUsage }> {
  const reader = res.body?.getReader();
  if (!reader) return { content: '', reasoning: '', toolCalls: [] };
  const decoder = new TextDecoder();
  let buf = '';
  let content = '';
  let reasoning = '';
  let usage: RawUsage | undefined;
  const tcMap = new Map<number, ChatToolCall>();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop() ?? '';
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      let chunk: {
        usage?: RawUsage;
        choices?: Array<{
          delta?: {
            content?: string | null;
            reasoning_content?: string | null;
            reasoning?: string | null;
            tool_calls?: Array<{ index?: number; id?: string; function?: { name?: string; arguments?: string } }>;
          };
        }>;
      };
      try {
        chunk = JSON.parse(payload) as typeof chunk;
      } catch {
        continue;
      }
      if (chunk.usage) usage = chunk.usage;
      const delta = chunk.choices?.[0]?.delta;
      if (!delta) continue;
      const rDelta = delta.reasoning_content ?? delta.reasoning ?? '';
      if (rDelta) {
        reasoning += rDelta;
        emit({ type: 'reasoning', delta: rDelta });
      }
      if (delta.content) {
        content += delta.content;
        emit({ type: 'text', delta: delta.content });
      }
      if (Array.isArray(delta.tool_calls)) {
        for (const part of delta.tool_calls) {
          const idx = part.index ?? 0;
          const cur = tcMap.get(idx) ?? { id: part.id ?? `tc-${idx}`, type: 'function', function: { name: '', arguments: '' } };
          if (part.id) cur.id = part.id;
          if (part.function?.name) cur.function.name += part.function.name;
          if (part.function?.arguments) cur.function.arguments += part.function.arguments;
          tcMap.set(idx, cur);
        }
      }
    }
  }
  return { content, reasoning, toolCalls: [...tcMap.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v), usage };
}

/**
 * Runs a real multi-turn OpenAI-compatible autonomous tool-calling agent loop.
 * Streams live reasoning tokens, tool calls, answer tokens, and usage via `onEvent`.
 * Falls back cleanly when a provider responds with non-SSE JSON.
 */
export async function runComposerAgentLoop(
  userMessage: string,
  deps: AgentLoopDeps
): Promise<AgentLoopResult | null> {
  const cfg = deps.providerConfig;
  if (cfg.mode !== 'live_llm' || !cfg.baseUrl || !cfg.model) return null;

  const useAnthropic = isAnthropicEndpoint(cfg.baseUrl);
  const endpoint = useAnthropic
    ? buildAnthropicMessagesUrl(cfg.baseUrl)
    : `${cfg.baseUrl.replace(/\/$/, '')}/chat/completions`;
  const headers: Record<string, string> = useAnthropic
    ? {
        'content-type': 'application/json',
        'anthropic-version': '2023-06-01',
        ...(cfg.apiKey ? { 'x-api-key': cfg.apiKey } : {}),
      }
    : {
        'content-type': 'application/json',
        ...(cfg.apiKey ? { authorization: `Bearer ${cfg.apiKey}` } : {}),
      };
  const emit = deps.onEvent ?? (() => {});

  const compacted = compactHistory(deps.history ?? []);
  if (compacted.compactedCount > 0) {
    emit({ type: 'compacted', count: compacted.compactedCount });
  }
  const ctxLines: string[] = [];
  if (deps.workspaceContext) {
    const wc = deps.workspaceContext;
    ctxLines.push(`Active mode: ${wc.mode}`);
    if (wc.localPath) ctxLines.push(`Local workspace path: ${wc.localPath}`);
    if (wc.linkedRepo) ctxLines.push(`Linked GitHub repo: ${wc.linkedRepo}`);
    if (wc.branch) ctxLines.push(`Git branch: ${wc.branch}${wc.dirty === true ? ' (dirty)' : wc.dirty === false ? ' (clean)' : ''}`);
  }
  const depth = deps.depth ?? 0;
  const isSubagent = depth > 0;
  const agentId = deps.agentId ?? `agent-${isSubagent ? `sub${depth}` : 'main'}-${Math.random().toString(36).slice(2, 8)}`;
  const parentAgentId = deps.parentAgentId;
  emit({ type: 'agent_start', agentId, ...(parentAgentId ? { parentAgentId } : {}), depth });
  const availableTools = isSubagent
    ? AGENT_TOOL_SCHEMAS.filter((t) => t.function.name !== 'gateloom_spawn_subagents')
    : AGENT_TOOL_SCHEMAS;

  const baseSystemPrompt = isSubagent
    ? `${BASE_AGENT_PROMPT}\n\nYou are an autonomous delegated subagent (depth=${depth}) working independently in parallel with sibling subagents. You have full access to all ${availableTools.length} GateLoom tools and no artificial round/time cap — take the steps needed to complete your assigned task thoroughly. You may call multiple independent tools in parallel within the same turn whenever helpful. If you detect you are stuck repeating the same step or hit an error, stop that dead end, adapt, and clearly report what worked and any issues encountered to the main agent so it can inform the user.\n\nOUTPUT FORMAT FOR SUBAGENT: Return a concise, factual Markdown report grounded strictly in actual tool outputs (key metrics, exact findings, errors, SHAs/URLs). Do NOT output OpenUI Lang (\`root = Stack(...)\`) — the main agent synthesizes the final OpenUI Lang dashboard after all subagents finish.`
    : `${SYSTEM_PROMPT}\n\nCRITICAL: Ignore any Markdown style from earlier messages. Start your final reply with \`root = Stack([...])\` using ONLY OpenUI Lang statements.`;
  let lastSteps: ComposerStepItem[] = [];
  const buildResult = (reply: string): AgentLoopResult => {
    if (lastSteps.some((s) => s.status === 'in_progress')) {
      lastSteps = lastSteps.map((s) => (s.status === 'in_progress' ? { ...s, status: 'done' } : s));
      emit({ type: 'steps', steps: lastSteps });
    }
    return {
      agentId,
      ...(parentAgentId ? { parentAgentId } : {}),
      reply,
      reasoning: totalReasoning,
      toolCalls,
      usage,
      scan: lastScan,
    };
  };

  const systemPrompt =
    ctxLines.length > 0
      ? `${baseSystemPrompt}\n\nActive Workspace Context:\n${ctxLines.join('\n')}`
      : baseSystemPrompt;
  let messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    ...compacted.messages,
    { role: 'user', content: userMessage },
  ];

  const learnedWindow = getLearnedRuntimeLimit(cfg.baseUrl, cfg.model);
  const compactionCfg: CompactionSettings = {
    ...COMPACTION_DEFAULTS,
    contextWindowTokens: learnedWindow ?? cfg.contextWindowTokens ?? detectModelContextWindow(cfg.model),
    ...(deps.compaction ?? {}),
  };
  let compactionThreshold = computeCompactionThreshold(compactionCfg.contextWindowTokens, compactionCfg.triggerRatio);
  const toolSchemasTokens = estimateTokens(JSON.stringify(availableTools));
  const subagentSnapshots = new Map<string, SubagentSnapshot>();
  let overflowRetries = 0;

  const runCompaction = async (reason: CompactionReason, targetBudgetTokens?: number) => {
    const beforeTokens = estimateMessagesTokens(messages);
    emit({ type: 'compaction_started', reason, beforeTokens, thresholdTokens: compactionThreshold });
    try {
      const result = await compactInLoopMessages(messages, {
        reason,
        settings: compactionCfg,
        targetBudgetTokens,
        subagents: [...subagentSnapshots.values()],
        llm: { endpoint, headers, model: cfg.model, signal: deps.signal },
      });
      if (result.compacted) {
        messages = result.messages as ChatMessage[];
        emit({ type: 'compacted', count: result.count });
      }
      emit({
        type: 'compaction_ended',
        reason,
        count: result.count,
        beforeTokens: result.beforeTokens,
        afterTokens: result.afterTokens,
        summary: result.summary,
        mode: result.mode,
      });
      return result;
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      emit({ type: 'compaction_failed', reason, error });
      return null;
    }
  };

  const toolCalls: ComposerToolCallRecord[] = [];
  const usage: AgentUsage = { promptTokens: 0, completionTokens: 0, reasoningTokens: 0, totalTokens: 0, steps: 0 };
  let contextRequestSequence = 0;
  const contextSnapshot = (
    requestId: string,
    status: AgentContextSnapshot['status'],
    measured?: { promptTokens: number; completionTokens: number },
  ): AgentContextSnapshot => {
    const systemTokens = estimateMessagesTokens(messages.filter((m) => m.role === 'system'));
    const toolOutputTokens = estimateMessagesTokens(messages.filter((m) => m.role === 'tool'));
    const conversationTokens = estimateMessagesTokens(messages.filter((m) => m.role !== 'system' && m.role !== 'tool'));
    return {
      requestId,
      ...(deps.sessionId ? { sessionId: deps.sessionId } : {}),
      model: cfg.model,
      contextWindowTokens: compactionCfg.contextWindowTokens,
      compactionThresholdTokens: compactionThreshold,
      estimatedPromptTokens: systemTokens + conversationTokens + toolSchemasTokens + toolOutputTokens,
      systemTokens,
      conversationTokens,
      toolSchemaTokens: toolSchemasTokens,
      toolOutputTokens,
      ...(measured ? {
        providerPromptTokens: measured.promptTokens,
        providerCompletionTokens: measured.completionTokens,
      } : {}),
      usage: { ...usage },
      status,
    };
  };
  let totalReasoning = '';
  let lastText = '';
  let lastScan: ScanRun | undefined;
  const maxRounds = deps.maxRounds;
  const seenRoundSigs = new Map<string, number>();

  // Manual user `/compact` command works identically across Web UI, Electron Desktop, and TUI.
  if (/^\/compact\b/i.test(userMessage.trim())) {
    const manualRes = await runCompaction('manual');
    const summaryText = manualRes?.compacted
      ? `Compacted ${manualRes.count} message(s): ${manualRes.beforeTokens} → ${manualRes.afterTokens} tokens (${manualRes.mode}, window=${compactionCfg.contextWindowTokens}).`
      : `Context is already compact (${manualRes?.beforeTokens ?? estimateMessagesTokens(messages)} / ${compactionCfg.contextWindowTokens} tokens) — nothing to compact yet.`;
    emit({ type: 'text', delta: summaryText });
    return buildResult(summaryText);
  }

  for (let round = 0; maxRounds === undefined || round < maxRounds; round++) {
    if (deps.signal?.aborted) {
      return buildResult(lastText || 'Stopped by user.');
    }
    if (compactionCfg.auto && estimateMessagesTokens(messages) + toolSchemasTokens >= compactionThreshold) {
      await runCompaction('auto');
    }
    const requestId = `${agentId}-request-${++contextRequestSequence}`;
    emit({ type: 'context', snapshot: contextSnapshot(requestId, 'estimated') });
    const useStream = Boolean(deps.onEvent);
    const body: Record<string, unknown> = useAnthropic
      ? buildAnthropicPayload(cfg.model, messages, availableTools, 4096, useStream)
      : {
          model: cfg.model,
          messages,
          tools: availableTools,
          tool_choice: 'auto',
          temperature: 0.2,
          ...(useStream ? { stream: true, stream_options: { include_usage: true } } : {}),
        };
    const requestBody = withReasoningParams(body, cfg.reasoningControl, cfg.reasoningEffort, useAnthropic);

    let res: Response;
    try {
      res = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify(requestBody), signal: deps.signal });
    } catch (err) {
      if (deps.signal?.aborted) {
        return buildResult(lastText || 'Stopped by user.');
      }
      if (toolCalls.length > 0) {
        const msg = lastText || summarizeCompletedTools(toolCalls, err instanceof Error ? err.message : 'request timed out');
        if (!lastText) emit({ type: 'text', delta: msg });
        return buildResult(msg);
      }
      const detail = err instanceof Error ? err.message : String(err);
      deps.onError?.({ model: cfg.model, detail });
      return null;
    }
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const raw = await res.text();
        if (raw) {
          try {
            const parsed = JSON.parse(raw) as { detail?: string; error?: { message?: string } | string; message?: string };
            detail =
              (typeof parsed.detail === 'string' && parsed.detail) ||
              (typeof parsed.error === 'string' && parsed.error) ||
              (typeof parsed.error === 'object' && parsed.error?.message) ||
              (typeof parsed.message === 'string' && parsed.message) ||
              raw;
          } catch {
            detail = raw;
          }
        }
      } catch {
        // ignore body read error
      }
      if (isContextOverflowError(res.status, detail) && compactionCfg.auto && overflowRetries < SHRINK_STEPS.length) {
        const learnedLimit = parseRuntimeContextLimitFromError(detail);
        if (learnedLimit !== undefined) {
          recordLearnedRuntimeLimit(cfg.baseUrl, cfg.model, learnedLimit);
          compactionCfg.contextWindowTokens = learnedLimit;
          compactionThreshold = computeCompactionThreshold(learnedLimit, compactionCfg.triggerRatio);
        }
        const beforeTokens = estimateMessagesTokens(messages);
        const step = SHRINK_STEPS[overflowRetries];
        overflowRetries += 1;
        const targetBudget =
          learnedLimit !== undefined
            ? Math.min(Math.floor(beforeTokens * step), Math.floor(learnedLimit * step))
            : Math.floor(beforeTokens * step);
        const shrunk = await runCompaction('overflow', targetBudget);
        if (shrunk?.compacted) {
          continue;
        }
      }
      if (toolCalls.length > 0) {
        const msg = lastText || summarizeCompletedTools(toolCalls, `provider returned HTTP ${res.status}: ${detail.slice(0, 180)}`);
        if (!lastText) emit({ type: 'text', delta: msg });
        return buildResult(msg);
      }
      deps.onError?.({ status: res.status, model: cfg.model, detail: detail.replace(/\s+/g, ' ').trim().slice(0, 240) });
      return null;
    }

    let stepContent = '';
    let stepReasoning = '';
    let stepToolCalls: ChatToolCall[] = [];
    let stepUsage: RawUsage | undefined;
    const ctype = res.headers.get('content-type') ?? '';

    if (ctype.includes('text/event-stream')) {
      try {
        const parsed = useAnthropic ? await readAnthropicSseStep(res, emit) : await readSseStep(res, emit);
        stepContent = parsed.content;
        stepReasoning = parsed.reasoning;
        stepToolCalls = parsed.toolCalls;
        stepUsage = parsed.usage;
      } catch (err) {
        if (deps.signal?.aborted) {
          return buildResult(lastText || 'Stopped by user.');
        }
        const reason = err instanceof Error ? err.message : 'stream interrupted';
        if (lastText || toolCalls.length > 0) {
          const msg = lastText || summarizeCompletedTools(toolCalls, reason);
          if (!lastText) emit({ type: 'text', delta: msg });
          return buildResult(msg);
        }
        return null;
      }
    } else if (useAnthropic) {
      let data: Parameters<typeof parseAnthropicResponse>[0];
      try {
        data = (await res.json()) as typeof data;
      } catch {
        return null;
      }
      const parsed = parseAnthropicResponse(data);
      stepContent = parsed.content;
      stepReasoning = parsed.reasoning;
      stepToolCalls = parsed.toolCalls;
      stepUsage = parsed.usage;
      if (stepReasoning) emit({ type: 'reasoning', delta: stepReasoning });
      if (stepContent) emit({ type: 'text', delta: stepContent });
    } else {
      let data: {
        usage?: RawUsage;
        choices?: Array<{
          message?: {
            content?: string | null;
            reasoning_content?: string | null;
            tool_calls?: ChatToolCall[];
          };
        }>;
      };
      try {
        data = (await res.json()) as typeof data;
      } catch {
        return null;
      }
      const msg = data.choices?.[0]?.message;
      if (!msg) return null;
      stepContent = msg.content ?? '';
      stepReasoning = msg.reasoning_content ?? '';
      stepToolCalls = msg.tool_calls ?? [];
      stepUsage = data.usage;
      if (stepReasoning) emit({ type: 'reasoning', delta: stepReasoning });
      if (stepContent) emit({ type: 'text', delta: stepContent });
    }

    if (stepReasoning) totalReasoning += (totalReasoning ? '\n' : '') + stepReasoning;
    if (stepContent) lastText = stepContent;
    addUsage(usage, stepUsage);
    emit({ type: 'usage', usage: { ...usage } });
    if (stepUsage?.prompt_tokens !== undefined && stepUsage.prompt_tokens > 0) {
      emit({
        type: 'context',
        snapshot: contextSnapshot(requestId, 'measured', {
          promptTokens: stepUsage.prompt_tokens,
          completionTokens: stepUsage.completion_tokens ?? 0,
        }),
      });
    }

    if (stepToolCalls.length === 0) {
      const reply = stepContent.trim();
      if (!reply) {
        if (lastText || toolCalls.length > 0) {
          const msg = lastText || summarizeCompletedTools(toolCalls, 'model returned an empty final response');
          if (!lastText) emit({ type: 'text', delta: msg });
          return buildResult(msg);
        }
        return null;
      }
      return buildResult(reply);
    }

    // Autonomous loop guard: stop if ANY identical tool-call signature repeats 3 times (catches A→A→A and A→B→A→B oscillations),
    // then run ONE tool-free final synthesis call so the user still receives a complete answer instead of a raw bullet list.
    const roundSig = toolSignature(stepToolCalls);
    const seenCount = (seenRoundSigs.get(roundSig) ?? 0) + 1;
    seenRoundSigs.set(roundSig, seenCount);
    if (seenCount >= 3) {
      if (!deps.signal?.aborted && toolCalls.length > 0) {
        try {
          const synthMessages: ChatMessage[] = [
            ...messages,
            {
              role: 'system',
              content:
                'You repeated the same tool call. Do NOT call any more tools. Synthesize your final answer now using ONLY the tool results already collected above. Follow the required output format.',
            },
          ];
          const synthBody: Record<string, unknown> = useAnthropic
            ? buildAnthropicPayload(cfg.model, synthMessages, [], 4096, useStream)
            : {
                model: cfg.model,
                messages: synthMessages,
                temperature: 0.2,
                ...(useStream ? { stream: true, stream_options: { include_usage: true } } : {}),
              };
          const synthRes = await fetch(endpoint, {
            method: 'POST',
            headers,
            body: JSON.stringify(withReasoningParams(synthBody, cfg.reasoningControl, cfg.reasoningEffort, useAnthropic)),
            signal: deps.signal,
          });
          if (synthRes.ok) {
            const synthType = synthRes.headers.get('content-type') ?? '';
            let synthContent = '';
            let synthUsage: RawUsage | undefined;
            if (synthType.includes('text/event-stream')) {
              const parsed = useAnthropic ? await readAnthropicSseStep(synthRes, emit) : await readSseStep(synthRes, emit);
              synthContent = parsed.content;
              synthUsage = parsed.usage;
            } else if (useAnthropic) {
              const data = (await synthRes.json()) as Parameters<typeof parseAnthropicResponse>[0];
              const parsed = parseAnthropicResponse(data);
              synthContent = parsed.content;
              synthUsage = parsed.usage;
              if (synthContent) emit({ type: 'text', delta: synthContent });
            } else {
              const data = (await synthRes.json()) as { usage?: RawUsage; choices?: Array<{ message?: { content?: string | null } }> };
              synthContent = data.choices?.[0]?.message?.content ?? '';
              synthUsage = data.usage;
              if (synthContent) emit({ type: 'text', delta: synthContent });
            }
            addUsage(usage, synthUsage);
            emit({ type: 'usage', usage: { ...usage } });
            if (synthContent.trim()) {
              return buildResult(synthContent.trim());
            }
          }
        } catch {
          // fall through to deterministic summary if synthesis call fails
        }
      }
      const msg = lastText || summarizeCompletedTools(toolCalls, 'detected repeated identical tool calls');
      if (!lastText) emit({ type: 'text', delta: msg });
      return buildResult(msg);
    }

    messages.push({ role: 'assistant', content: stepContent || null, tool_calls: stepToolCalls });

    const mode: ApprovalMode = deps.approvalMode ?? 'auto';
    const runTool = deps.toolExecutor ?? execAgentTool;
    const slotResults: Array<{ record: ComposerToolCallRecord; content: string } | undefined> = new Array(stepToolCalls.length);
    const parsedArgs: Array<Record<string, unknown> | undefined> = new Array(stepToolCalls.length);
    const parallelIndices: number[] = [];
    const serialIndices: number[] = [];

    const isSerialTool = (name: string, args: Record<string, unknown>): boolean => {
      if (
        name === 'gateloom_ask_user' ||
        name === 'gateloom_update_steps' ||
        name === 'gateloom_compact_context' ||
        name === 'workspace_write_file'
      ) {
        return true;
      }
      return Boolean(deps.requirePermissions && shouldRequestPermission(name, args, mode));
    };

    for (let i = 0; i < stepToolCalls.length; i++) {
      const tc = stepToolCalls[i];
      const started = Date.now();
      try {
        const args = tc.function.arguments ? (JSON.parse(tc.function.arguments) as Record<string, unknown>) : {};
        parsedArgs[i] = args;
        if (isSerialTool(tc.function.name, args)) serialIndices.push(i);
        else parallelIndices.push(i);
      } catch (err) {
        const parseErr = `Invalid tool arguments JSON for ${tc.function.name}: ${err instanceof Error ? err.message : String(err)}. Raw: ${tc.function.arguments}`;
        const record: ComposerToolCallRecord = {
          id: tc.id,
          name: tc.function.name,
          args: {},
          ok: false,
          durationMs: Date.now() - started,
          summary: parseErr.slice(0, 180),
        };
        slotResults[i] = { record, content: JSON.stringify({ error: parseErr }) };
        emit({ type: 'tool_done', call: record });
      }
    }

    const executeToolCall = async (idx: number): Promise<void> => {
      const tc = stepToolCalls[idx];
      const args = parsedArgs[idx] ?? {};
      const started = Date.now();

      if (tc.function.name === 'gateloom_spawn_subagents') {
        if (depth >= 1) {
          const guardMsg = 'Subagent recursion denied (depth >= 1). Complete your assigned task directly using available tools.';
          const record: ComposerToolCallRecord = {
            id: tc.id,
            name: tc.function.name,
            args,
            ok: false,
            durationMs: Date.now() - started,
            summary: guardMsg,
          };
          slotResults[idx] = { record, content: JSON.stringify({ error: guardMsg }) };
          emit({ type: 'tool_done', call: record });
          return;
        }
        const rawTasks = Array.isArray(args.tasks) ? args.tasks : [];
        const MAX_SUBAGENTS = 6;
        const tasks = rawTasks
          .filter((item): item is { role?: unknown; task?: unknown } => Boolean(item && typeof item === 'object'))
          .map((item, sIdx) => ({
            role: typeof item.role === 'string' && item.role.trim() ? item.role.trim() : `Subagent ${sIdx + 1}`,
            task: typeof item.task === 'string' ? item.task.trim() : '',
          }))
          .filter((item) => item.task.length > 0)
          .slice(0, MAX_SUBAGENTS);
        if (tasks.length === 0) {
          const errMsg = 'gateloom_spawn_subagents requires a non-empty tasks array with { role, task }.';
          const record: ComposerToolCallRecord = {
            id: tc.id,
            name: tc.function.name,
            args,
            ok: false,
            durationMs: Date.now() - started,
            summary: errMsg,
          };
          slotResults[idx] = { record, content: JSON.stringify({ error: errMsg }) };
          emit({ type: 'tool_done', call: record });
          return;
        }
        const runChild = deps.subagentRunner ?? runComposerAgentLoop;
        const settled = await Promise.allSettled(
          tasks.map(async (item, sIdx) => {
            const subagentId = `${agentId}:sub-${sIdx + 1}`;
            const subStart = Date.now();
            subagentSnapshots.set(subagentId, { subagentId, role: item.role, status: 'running', summary: item.task.slice(0, 120) });
            emit({ type: 'subagent_start', subagentId, parentAgentId: agentId, role: item.role, task: item.task });
            try {
              const childRes = await runChild(item.task, {
                ...deps,
                depth: depth + 1,
                agentId: subagentId,
                parentAgentId: agentId,
                history: [],
                onEvent: (childEv) => {
                  if (childEv.type === 'reasoning') {
                    emit({ type: 'subagent_reasoning', subagentId, role: item.role, delta: childEv.delta });
                  } else if (childEv.type === 'tool_start') {
                    emit({
                      type: 'subagent_tool_start',
                      subagentId,
                      role: item.role,
                      id: childEv.id,
                      name: childEv.name,
                      args: childEv.args,
                    });
                  } else if (childEv.type === 'tool_output') {
                    emit({
                      type: 'subagent_tool_output',
                      subagentId,
                      role: item.role,
                      id: childEv.id,
                      chunk: childEv.chunk,
                    });
                  } else if (childEv.type === 'tool_done') {
                    emit({
                      type: 'subagent_tool_done',
                      subagentId,
                      role: item.role,
                      call: childEv.call,
                    });
                  } else if (childEv.type === 'scan') {
                    lastScan = childEv.scan;
                    emit({ type: 'scan', scan: childEv.scan });
                  }
                },
              });
              const durationMs = Date.now() - subStart;
              const childUsage: AgentUsage = childRes?.usage ?? {
                promptTokens: 0,
                completionTokens: 0,
                reasoningTokens: 0,
                totalTokens: 0,
                steps: 0,
              };
              const childTools = childRes?.toolCalls ?? [];
              const aborted = Boolean(deps.signal?.aborted);
              const ok = Boolean(childRes) && !aborted;
              const report = childRes?.reply ?? (aborted ? 'Stopped by user.' : 'Subagent returned no response.');
              const summary = aborted
                ? 'Stopped by user'
                : ok
                  ? `${childTools.length} tool(s) · ${(durationMs / 1000).toFixed(1)}s`
                  : 'No response returned';
              if (childRes?.scan) {
                lastScan = childRes.scan;
              }
              usage.promptTokens += childUsage.promptTokens;
              usage.completionTokens += childUsage.completionTokens;
              usage.reasoningTokens += childUsage.reasoningTokens;
              usage.totalTokens += childUsage.totalTokens;
              usage.steps += childUsage.steps;
              emit({ type: 'usage', usage: { ...usage } });
              subagentSnapshots.set(subagentId, { subagentId, role: item.role, status: ok ? 'completed' : 'failed', summary });
              emit({
                type: 'subagent_done',
                subagentId,
                parentAgentId: agentId,
                role: item.role,
                ok,
                durationMs,
                summary,
                report,
                toolCalls: childTools,
                usage: childUsage,
              });
              return { subagentId, role: item.role, task: item.task, ok, durationMs, toolCalls: childTools.length, report };
            } catch (err) {
              const durationMs = Date.now() - subStart;
              const errMsg = err instanceof Error ? err.message : String(err);
              const emptyUsage: AgentUsage = { promptTokens: 0, completionTokens: 0, reasoningTokens: 0, totalTokens: 0, steps: 0 };
              subagentSnapshots.set(subagentId, { subagentId, role: item.role, status: 'failed', summary: errMsg.slice(0, 120) });
              emit({
                type: 'subagent_done',
                subagentId,
                parentAgentId: agentId,
                role: item.role,
                ok: false,
                durationMs,
                summary: errMsg.slice(0, 120),
                report: `ERROR: ${errMsg}`,
                toolCalls: [],
                usage: emptyUsage,
              });
              return { subagentId, role: item.role, task: item.task, ok: false, durationMs, toolCalls: 0, error: errMsg, report: '' };
            }
          }),
        );
        const reports = settled.map((s) => (s.status === 'fulfilled' ? s.value : { ok: false, error: String(s.reason) }));
        const okCount = reports.filter((r) => r.ok).length;
        const record: ComposerToolCallRecord = {
          id: tc.id,
          name: tc.function.name,
          args: { count: tasks.length, roles: tasks.map((t) => t.role) },
          ok: okCount > 0,
          durationMs: Date.now() - started,
          summary: `${okCount}/${tasks.length} subagent(s) completed in parallel`,
        };
        slotResults[idx] = { record, content: JSON.stringify({ subagents: reports }) };
        emit({ type: 'tool_done', call: record });
        return;
      }

      if (tc.function.name === 'gateloom_compact_context') {
        const res = await runCompaction('manual');
        const compactedOk = Boolean(res?.compacted);
        const summary = compactedOk
          ? `Compacted ${res!.count} msg(s) (${res!.beforeTokens} → ${res!.afterTokens} tok, ${res!.mode})`
          : 'Context already compact enough — nothing to summarize.';
        const record: ComposerToolCallRecord = {
          id: tc.id,
          name: tc.function.name,
          args,
          ok: true,
          durationMs: Date.now() - started,
          summary,
        };
        slotResults[idx] = {
          record,
          content: JSON.stringify({
            ok: true,
            compacted: compactedOk,
            count: res?.count ?? 0,
            beforeTokens: res?.beforeTokens ?? 0,
            afterTokens: res?.afterTokens ?? 0,
            mode: res?.mode ?? 'deterministic',
          }),
        };
        emit({ type: 'tool_done', call: record });
        return;
      }

      if (tc.function.name === 'gateloom_update_steps') {
        const rawSteps = Array.isArray(args.steps) ? args.steps : [];
        const allowed = new Set<ComposerStepStatus>(['pending', 'in_progress', 'done', 'failed', 'skipped']);
        const steps: ComposerStepItem[] = rawSteps
          .filter((item): item is { title?: unknown; status?: unknown } => Boolean(item && typeof item === 'object'))
          .map((item) => ({
            title: String(item.title ?? '').trim(),
            status: (allowed.has(item.status as ComposerStepStatus) ? item.status : 'pending') as ComposerStepStatus,
          }))
          .filter((item) => item.title.length > 0)
          .slice(0, 12);
        lastSteps = steps;
        emit({ type: 'steps', steps });
        const doneCount = steps.filter((s) => s.status === 'done').length;
        const record: ComposerToolCallRecord = {
          id: tc.id,
          name: tc.function.name,
          args: { steps },
          ok: true,
          durationMs: Date.now() - started,
          summary: `${doneCount}/${steps.length} steps complete`,
        };
        slotResults[idx] = { record, content: JSON.stringify({ ok: true, count: steps.length }) };
        emit({ type: 'tool_done', call: record });
        return;
      }

      if (tc.function.name === 'gateloom_ask_user') {
        const question = typeof args.question === 'string' ? args.question.trim() : 'Choose an option:';
        const options = Array.isArray(args.options) ? args.options.map((x) => String(x)).filter(Boolean) : [];
        const answer = await requestUserQuestion({
          question,
          options,
          multiSelect: Boolean(args.multiSelect),
          recommended: typeof args.recommended === 'string' ? args.recommended : undefined,
          approvalMode: deps.approvalMode ?? 'auto',
          signal: deps.signal,
          onRequest: (ev) => emit(ev),
        });
        const record: ComposerToolCallRecord = {
          id: tc.id,
          name: tc.function.name,
          args,
          ok: !answer.skipped || (deps.approvalMode === 'full'),
          durationMs: Date.now() - started,
          summary: answer.skipped
            ? 'Skipped (auto-selected recommended option).'
            : `Answered: ${[...(answer.selected ?? []), answer.custom].filter(Boolean).join(' · ') || 'none'}`,
        };
        slotResults[idx] = { record, content: JSON.stringify(answer) };
        emit({ type: 'tool_done', call: record });
        return;
      }

      if (deps.requirePermissions && shouldRequestPermission(tc.function.name, args, mode)) {
        const decision = await requestPermission({
          sessionId: deps.sessionId ?? 'default',
          tool: tc.function.name,
          toolArgs: args,
          approvalMode: mode,
          signal: deps.signal,
          onRequest: (ev) => emit(ev),
        });
        if (decision === 'deny') {
          const deniedMsg = `Permission denied by user for tool ${tc.function.name}.`;
          const record: ComposerToolCallRecord = {
            id: tc.id,
            name: tc.function.name,
            args,
            ok: false,
            durationMs: Date.now() - started,
            summary: deniedMsg,
          };
          slotResults[idx] = { record, content: JSON.stringify({ error: deniedMsg }) };
          emit({ type: 'tool_done', call: record });
          return;
        }
      }

      emit({ type: 'tool_start', id: tc.id, name: tc.function.name, args });
      try {
        const result = await runTool(tc.function.name, args, {
          ...deps,
          signal: deps.signal,
          onOutput: (chunk) => emit({ type: 'tool_output', id: tc.id, chunk }),
        });
        if (result.scan) {
          lastScan = result.scan;
          emit({ type: 'scan', scan: result.scan });
        }
        const record: ComposerToolCallRecord = {
          id: tc.id,
          name: tc.function.name,
          args,
          ok: true,
          durationMs: Date.now() - started,
          summary: result.summary,
          ...(result.fileChange ? { fileChange: result.fileChange } : {}),
          ...(result.cwd ? { cwd: result.cwd } : {}),
          ...(typeof result.exitCode === 'number' ? { exitCode: result.exitCode } : {}),
        };
        const sanitizedJson = JSON.stringify(sanitizeToolOutputForLlm(result.output));
        const bounded = truncateToolOutput(sanitizedJson, {
          maxChars: compactionCfg.maxToolOutputChars,
          toolName: tc.function.name,
        });
        slotResults[idx] = { record, content: bounded.text };
        emit({ type: 'tool_done', call: record });
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        const record: ComposerToolCallRecord = {
          id: tc.id,
          name: tc.function.name,
          args,
          ok: false,
          durationMs: Date.now() - started,
          summary: errMsg,
        };
        slotResults[idx] = { record, content: JSON.stringify({ error: errMsg }) };
        emit({ type: 'tool_done', call: record });
      }
    };

    if (parallelIndices.length > 0) {
      await Promise.allSettled(parallelIndices.map((idx) => executeToolCall(idx)));
    }
    for (const idx of serialIndices) {
      await executeToolCall(idx);
    }
    for (let i = 0; i < stepToolCalls.length; i++) {
      const slot = slotResults[i];
      if (!slot) continue;
      toolCalls.push(slot.record);
      messages.push({ role: 'tool', tool_call_id: stepToolCalls[i].id, content: slot.content });
    }
  }

  return buildResult(lastText || `Completed ${toolCalls.length} tool call(s).`);
}
