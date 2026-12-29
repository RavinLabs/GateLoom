import crypto from 'node:crypto';
import type { ApprovalMode } from './permissions.js';

export interface QuestionRequestEvent {
  type: 'question_request';
  id: string;
  question: string;
  options: string[];
  multiSelect: boolean;
  recommended?: string;
}

export interface UserQuestionAnswer {
  selected?: string[];
  custom?: string;
  skipped?: boolean;
}

interface PendingQuestion {
  resolve: (ans: UserQuestionAnswer) => void;
  timer: NodeJS.Timeout;
}

const pendingQuestions = new Map<string, PendingQuestion>();

export function resolveUserQuestion(id: string, answer: UserQuestionAnswer): boolean {
  const entry = pendingQuestions.get(id);
  if (!entry) return false;
  pendingQuestions.delete(id);
  clearTimeout(entry.timer);
  entry.resolve(answer);
  return true;
}

export function pendingQuestionCount(): number {
  return pendingQuestions.size;
}

/**
 * Pauses the Composer agent loop to ask the user an interactive MCQ / custom-answer question.
 * In `full` approval mode, returns immediately with `skipped: true` so the LLM decides autonomously.
 * Safely resolves to `skipped: true` on timeout or abort.
 */
export function requestUserQuestion(args: {
  question: string;
  options: string[];
  multiSelect?: boolean;
  recommended?: string;
  approvalMode?: ApprovalMode;
  timeoutMs?: number;
  signal?: AbortSignal;
  onRequest: (ev: QuestionRequestEvent) => void;
}): Promise<UserQuestionAnswer> {
  if (args.approvalMode === 'full') {
    return Promise.resolve({
      skipped: true,
      selected: args.recommended ? [args.recommended] : args.options[0] ? [args.options[0]] : [],
    });
  }
  if (args.signal?.aborted) return Promise.resolve({ skipped: true });

  const id = `q-${crypto.randomUUID().slice(0, 8)}`;
  const cleanOptions = args.options.map((o) => String(o).trim()).filter(Boolean).slice(0, 8);
  return new Promise<UserQuestionAnswer>((resolve) => {
    const finish = (ans: UserQuestionAnswer) => {
      if (!pendingQuestions.has(id)) return;
      pendingQuestions.delete(id);
      clearTimeout(timer);
      resolve(ans);
    };
    const timer = setTimeout(() => finish({ skipped: true }), args.timeoutMs ?? 120_000);
    timer.unref?.();
    args.signal?.addEventListener('abort', () => finish({ skipped: true }), { once: true });
    pendingQuestions.set(id, { resolve, timer });
    args.onRequest({
      type: 'question_request',
      id,
      question: args.question,
      options: cleanOptions,
      multiSelect: Boolean(args.multiSelect),
      ...(args.recommended ? { recommended: args.recommended } : {}),
    });
  });
}
