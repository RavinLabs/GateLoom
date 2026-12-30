import type { ProviderConfig } from '../config.js';
import type { RunStore } from '../store.js';
import type { ScanRun } from '../types.js';
import { AGENT_TOOL_SCHEMAS, execAgentTool, type WorkspaceContext } from './agentTools.js';
import { compactHistory } from './compact.js';
import { requestPermission, shouldRequestPermission, type ApprovalMode, type PermissionRequestEvent } from './permissions.js';
import { requestUserQuestion, type QuestionRequestEvent } from './userQuestions.js';

export interface ComposerToolCallRecord {
  id?: string;
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
  durationMs: number;
  summary: string;
}

export interface AgentUsage {
  promptTokens: number;
  completionTokens: number;
  reasoningTokens: number;
  totalTokens: number;
  steps: number;
}

export type AgentStreamEvent =
  | { type: 'reasoning'; delta: string }
  | { type: 'text'; delta: string }
  | { type: 'tool_start'; id: string; name: string; args: Record<string, unknown> }
  | { type: 'tool_output'; id: string; chunk: string }
  | { type: 'tool_done'; call: ComposerToolCallRecord }
  | PermissionRequestEvent
  | QuestionRequestEvent
  | { type: 'compacted'; count: number }
  | { type: 'scan'; scan: ScanRun }
  | { type: 'usage'; usage: AgentUsage };

export interface AgentLoopResult {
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
  signal?: AbortSignal;
  onEvent?: (ev: AgentStreamEvent) => void;
}

import { OPENUI_LANG_SYSTEM_PROMPT } from './openUiPrompt.js';

export const SYSTEM_PROMPT = [
  'You are GateLoom, an autonomous engineering & security agent for universal 8-category cross-file risk verification (CI/CD, Containers, Kubernetes/Helm, IaC/Terraform, Serverless/Edge, Packages, Secrets/Headers, Governance).',
  'You decide autonomously which tools to call, in what order, and how many steps are needed to fulfill the user request.',
  'Never invent scan results, file contents, SHAs, digests, or command outputs. If a tool returns an error or invalid-JSON notice, inspect the error and adjust.',
  'Keep final answers crisp, accurate, and grounded in actual tool output.',
  '',
  OPENUI_LANG_SYSTEM_PROMPT,
].join('\n');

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

  const endpoint = `${cfg.baseUrl.replace(/\/$/, '')}/chat/completions`;
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (cfg.apiKey) headers.authorization = `Bearer ${cfg.apiKey}`;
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
  const systemPrompt =
    ctxLines.length > 0
      ? `${SYSTEM_PROMPT}\n\nActive Workspace Context:\n${ctxLines.join('\n')}\n\nCRITICAL: Ignore any Markdown style from earlier messages. Start your final reply with \`root = Stack([...])\` using ONLY OpenUI Lang statements.`
      : `${SYSTEM_PROMPT}\n\nCRITICAL: Ignore any Markdown style from earlier messages. Start your final reply with \`root = Stack([...])\` using ONLY OpenUI Lang statements.`;
  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    ...compacted.messages,
    { role: 'user', content: userMessage },
  ];

  const toolCalls: ComposerToolCallRecord[] = [];
  const usage: AgentUsage = { promptTokens: 0, completionTokens: 0, reasoningTokens: 0, totalTokens: 0, steps: 0 };
  let totalReasoning = '';
  let lastText = '';
  let lastScan: ScanRun | undefined;
  const maxRounds = deps.maxRounds;
  let lastRoundSig = '';
  let repeatCount = 0;

  for (let round = 0; maxRounds === undefined || round < maxRounds; round++) {
    if (deps.signal?.aborted) {
      return { reply: lastText || 'Stopped by user.', reasoning: totalReasoning, toolCalls, usage, scan: lastScan };
    }
    const useStream = Boolean(deps.onEvent);
    const body: Record<string, unknown> = {
      model: cfg.model,
      messages,
      tools: AGENT_TOOL_SCHEMAS,
      tool_choice: 'auto',
      temperature: 0.2,
      ...(useStream ? { stream: true, stream_options: { include_usage: true } } : {}),
    };
    if (cfg.reasoningEffort) body.reasoning_effort = cfg.reasoningEffort;

    let res: Response;
    try {
      res = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify(body), signal: deps.signal });
    } catch (err) {
      if (deps.signal?.aborted) {
        return { reply: lastText || 'Stopped by user.', reasoning: totalReasoning, toolCalls, usage, scan: lastScan };
      }
      if (toolCalls.length > 0) {
        const msg = lastText || summarizeCompletedTools(toolCalls, err instanceof Error ? err.message : 'request timed out');
        if (!lastText) emit({ type: 'text', delta: msg });
        return { reply: msg, reasoning: totalReasoning, toolCalls, usage, scan: lastScan };
      }
      return null;
    }
    if (!res.ok) {
      if (toolCalls.length > 0) {
        const msg = lastText || summarizeCompletedTools(toolCalls, `provider returned HTTP ${res.status}`);
        if (!lastText) emit({ type: 'text', delta: msg });
        return { reply: msg, reasoning: totalReasoning, toolCalls, usage, scan: lastScan };
      }
      return null;
    }

    let stepContent = '';
    let stepReasoning = '';
    let stepToolCalls: ChatToolCall[] = [];
    let stepUsage: RawUsage | undefined;
    const ctype = res.headers.get('content-type') ?? '';

    if (ctype.includes('text/event-stream')) {
      try {
        const parsed = await readSseStep(res, emit);
        stepContent = parsed.content;
        stepReasoning = parsed.reasoning;
        stepToolCalls = parsed.toolCalls;
        stepUsage = parsed.usage;
      } catch (err) {
        if (deps.signal?.aborted) {
          return { reply: lastText || 'Stopped by user.', reasoning: totalReasoning, toolCalls, usage, scan: lastScan };
        }
        const reason = err instanceof Error ? err.message : 'stream interrupted';
        if (lastText || toolCalls.length > 0) {
          const msg = lastText || summarizeCompletedTools(toolCalls, reason);
          if (!lastText) emit({ type: 'text', delta: msg });
          return { reply: msg, reasoning: totalReasoning, toolCalls, usage, scan: lastScan };
        }
        return null;
      }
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

    if (stepToolCalls.length === 0) {
      const reply = stepContent.trim();
      if (!reply) return null;
      return { reply, reasoning: totalReasoning, toolCalls, usage, scan: lastScan };
    }

    // Autonomous loop guard: stop only if the model repeats the exact same tool call signature 3 rounds in a row.
    const roundSig = toolSignature(stepToolCalls);
    if (roundSig === lastRoundSig) {
      repeatCount += 1;
      if (repeatCount >= 2) {
        const msg = lastText || summarizeCompletedTools(toolCalls, 'detected repeated identical tool calls');
        if (!lastText) emit({ type: 'text', delta: msg });
        return { reply: msg, reasoning: totalReasoning, toolCalls, usage, scan: lastScan };
      }
    } else {
      lastRoundSig = roundSig;
      repeatCount = 0;
    }

    messages.push({ role: 'assistant', content: stepContent || null, tool_calls: stepToolCalls });

    for (const tc of stepToolCalls) {
      const started = Date.now();
      let args: Record<string, unknown>;
      try {
        args = tc.function.arguments ? (JSON.parse(tc.function.arguments) as Record<string, unknown>) : {};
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
        toolCalls.push(record);
        emit({ type: 'tool_done', call: record });
        messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify({ error: parseErr }) });
        continue;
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
        toolCalls.push(record);
        emit({ type: 'tool_done', call: record });
        messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(answer) });
        continue;
      }

      const mode: ApprovalMode = deps.approvalMode ?? 'auto';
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
          toolCalls.push(record);
          emit({ type: 'tool_done', call: record });
          messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify({ error: deniedMsg }) });
          continue;
        }
      }

      emit({ type: 'tool_start', id: tc.id, name: tc.function.name, args });
      try {
        const result = await execAgentTool(tc.function.name, args, {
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
        };
        toolCalls.push(record);
        emit({ type: 'tool_done', call: record });
        messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(result.output) });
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
        toolCalls.push(record);
        emit({ type: 'tool_done', call: record });
        messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify({ error: errMsg }) });
      }
    }
  }

  return {
    reply: lastText || `Completed ${toolCalls.length} tool call(s).`,
    reasoning: totalReasoning,
    toolCalls,
    usage,
    scan: lastScan,
  };
}
