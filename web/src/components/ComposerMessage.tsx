import { useEffect, useState, type ReactNode } from 'react';
import { Bot, Brain, Check, ChevronRight, Copy, Loader2, ShieldAlert, Wrench } from 'lucide-react';
import { OpenUiOutput } from '../openui/OpenUiOutput.tsx';
import { ComposerQuestionCard } from './ComposerQuestionCard.tsx';
import type {
  AgentUsage,
  ComposerPart,
  ComposerToolCallRecord,
  PendingPermission,
  PendingQuestion,
  PermissionDecision,
  SubagentRecord,
  UserQuestionAnswer,
} from '../apiTypes.ts';
import './composerActivity.css';

export interface ComposerMsg {
  id?: string;
  sessionId?: string;
  agentId?: string;
  parentAgentId?: string;
  ts?: number;
  role: 'user' | 'assistant';
  text: string;
  intent?: string;
  meta?: string;
  agents?: string[];
  reasoning?: string;
  toolCalls?: ComposerToolCallRecord[];
  parts?: ComposerPart[];
  pendingPermission?: PendingPermission | null;
  pendingQuestion?: PendingQuestion | null;
  compactedCount?: number;
  usage?: AgentUsage;
  streaming?: boolean;
}

interface ComposerMessageProps {
  msg: ComposerMsg;
  copied: boolean;
  onCopy: () => void;
  onPermission?: (id: string, decision: PermissionDecision) => void;
  onAnswerQuestion?: (id: string, answer: UserQuestionAnswer) => void;
  onActionPrompt?: (prompt: string) => void;
}

function formatWorkedLabel(msg: ComposerMsg, stepCount: number): string {
  if (msg.streaming) return 'Working…';
  const metaMatch = msg.meta?.match(/(\d+(?:\.\d+)?s)/);
  if (metaMatch) return `Worked for ${metaMatch[1]}`;
  const totalMs = (msg.parts ?? [])
    .filter((p): p is Extract<ComposerPart, { type: 'tool' }> => p.type === 'tool')
    .reduce((sum, p) => sum + (p.call.durationMs || 0), 0) ||
    (msg.toolCalls ?? []).reduce((sum, tc) => sum + (tc.durationMs || 0), 0);
  if (totalMs >= 1000) return `Worked for ${(totalMs / 1000).toFixed(1)}s`;
  if (totalMs > 0) return `Worked for ${totalMs}ms`;
  return stepCount === 1 ? 'Worked · 1 step' : `Worked · ${stepCount} steps`;
}

function AnimatedTile({
  header,
  mono,
  defaultOpen = false,
  children,
}: {
  header: ReactNode;
  mono?: boolean;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => {
    setOpen(defaultOpen);
  }, [defaultOpen]);

  return (
    <div className="cm-tile">
      <button
        type="button"
        className={`cm-tile-head ${mono ? 'cm-tile-head-mono' : ''}`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className={`cm-chevron ${open ? 'cm-chevron-open' : ''}`}>
          <ChevronRight size={12} />
        </span>
        {header}
      </button>
      <div className={`cm-collapse ${open ? 'cm-collapse-open' : ''}`} aria-hidden={!open}>
        <div className="cm-collapse-inner">
          <div className="cm-tile-body">{children}</div>
        </div>
      </div>
    </div>
  );
}

function ToolTile({
  tc,
  output,
}: {
  tc: ComposerToolCallRecord;
  output?: string;
}) {
  const isTerminal = tc.name === 'workspace_run_command';
  const cmdText = isTerminal && typeof tc.args?.command === 'string' ? tc.args.command : null;
  const hasArgs = Boolean(tc.args && Object.keys(tc.args).length > 0 && !cmdText);
  return (
    <AnimatedTile
      mono
      defaultOpen={Boolean(tc.running && (output || cmdText))}
      header={
        <>
          {tc.running ? (
            <Loader2 size={11} className="spin" style={{ color: 'var(--accent)', flexShrink: 0 }} />
          ) : (
            <Wrench size={11} style={{ color: tc.ok ? '#4ade80' : '#f87171', flexShrink: 0 }} />
          )}
          <span style={{ color: 'var(--text)' }}>{tc.name}</span>
          <span style={{ color: tc.running ? 'var(--accent)' : tc.ok ? '#4ade80' : '#f87171' }}>
            {tc.running ? 'running' : tc.ok ? 'ok' : 'err'}
          </span>
          {cmdText && (
            <span className="cm-thinking-preview" style={{ fontFamily: 'var(--font-mono)' }}>
              $ {cmdText}
            </span>
          )}
          {!tc.running && <span className="muted" style={{ marginLeft: 'auto', flexShrink: 0 }}>{tc.durationMs}ms</span>}
        </>
      }
    >
      {cmdText && (
        <div className="cm-tile-terminal">
          <div className="cm-tile-terminal-cmd">$ {cmdText}</div>
          {output && <pre className="cm-tile-pre">{output}</pre>}
        </div>
      )}
      {hasArgs && (
        <div className="cm-tile-section">
          <div className="cm-tile-label">Arguments</div>
          <pre className="cm-tile-args">{JSON.stringify(tc.args, null, 2)}</pre>
        </div>
      )}
      {tc.summary && (
        <div className="cm-tile-section">
          <div className="cm-tile-label">Result</div>
          <div className={tc.ok ? 'muted' : 'cm-tile-err'}>{tc.summary}</div>
        </div>
      )}
      {!cmdText && output && (
        <div className="cm-tile-section">
          <div className="cm-tile-label">Output</div>
          <pre className="cm-tile-pre">{output}</pre>
        </div>
      )}
      {!tc.summary && !output && !hasArgs && !cmdText && <div className="muted">No additional output.</div>}
    </AnimatedTile>
  );
}

function latestReasoningLine(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  return lines.length > 0 ? lines[lines.length - 1] : '';
}

function ThinkingTile({ text, active }: { text: string; active: boolean }) {
  const preview = latestReasoningLine(text);
  return (
    <AnimatedTile
      defaultOpen={false}
      header={
        <>
          <Brain
            size={12}
            className={active ? 'cm-thinking-icon-active' : undefined}
            style={{ color: 'var(--accent)', flexShrink: 0 }}
          />
          <span className={active ? 'cm-thinking-label-active' : undefined} style={{ flexShrink: 0 }}>
            Thinking
          </span>
          {active && preview && (
            <span key={preview.slice(0, 48)} className="cm-thinking-preview">
              {preview}
            </span>
          )}
        </>
      }
    >
      {text}
    </AnimatedTile>
  );
}

function SubagentTile({ subagent }: { subagent: SubagentRecord }) {
  const running = subagent.status === 'running';
  const ok = subagent.status === 'completed';
  const preview = running ? latestReasoningLine(subagent.reasoning) : '';
  const statusColor = running ? 'var(--accent)' : ok ? '#4ade80' : '#f87171';
  const statusLabel = running
    ? 'running'
    : subagent.summary || (ok ? 'completed' : 'failed');

  return (
    <div className="cm-subagent">
      <AnimatedTile
        defaultOpen={false}
        header={
          <>
            {running ? (
              <Loader2 size={11} className="spin" style={{ color: 'var(--accent)', flexShrink: 0 }} />
            ) : (
              <Bot size={12} style={{ color: statusColor, flexShrink: 0 }} />
            )}
            <span style={{ color: 'var(--text)', fontWeight: 600, flexShrink: 0 }}>{subagent.role}</span>
            <span style={{ color: statusColor, fontSize: 10.5, fontFamily: 'var(--font-mono)', flexShrink: 0 }}>
              · {statusLabel}
            </span>
            {running && preview && (
              <span key={preview.slice(0, 48)} className="cm-thinking-preview">
                {preview}
              </span>
            )}
          </>
        }
      >
        <div className="cm-subagent-body">
          {subagent.task && <div className="cm-subagent-task">{subagent.task}</div>}
          {subagent.reasoning && <ThinkingTile text={subagent.reasoning} active={running} />}
          {subagent.toolCalls.map((t, idx) => (
            <ToolTile key={t.call.id ?? `${subagent.subagentId}-t-${idx}`} tc={t.call} output={t.output} />
          ))}
          {subagent.report && (
            <div className="cm-subagent-report">
              <div className="cm-subagent-report-label">Report to main agent</div>
              <div>{subagent.report}</div>
            </div>
          )}
        </div>
      </AnimatedTile>
    </div>
  );
}

export function ComposerMessage({ msg, copied, onCopy, onPermission, onAnswerQuestion, onActionPrompt }: ComposerMessageProps) {
  const hasOrderedParts = Array.isArray(msg.parts) && msg.parts.length > 0;
  // Keep ONLY the trailing text part (final answer / OpenUI Lang dashboard) outside the activity timeline.
  // Any earlier text parts stay inline right where the model wrote them so narration never gets glued together
  // or corrupts OpenUI Lang parsing!
  const lastPartIdx = hasOrderedParts ? msg.parts!.length - 1 : -1;
  const trailingTextIdx =
    hasOrderedParts && msg.parts![lastPartIdx]?.type === 'text' ? lastPartIdx : -1;
  const timelineParts = hasOrderedParts
    ? trailingTextIdx >= 0
      ? msg.parts!.slice(0, trailingTextIdx)
      : msg.parts!
    : [];
  const trailingText =
    hasOrderedParts && trailingTextIdx >= 0
      ? (msg.parts![trailingTextIdx] as Extract<ComposerPart, { type: 'text' }>).text
      : '';

  const hasFallbackActivity = !hasOrderedParts && Boolean(msg.reasoning || (msg.toolCalls && msg.toolCalls.length > 0));
  const activityCount = hasOrderedParts
    ? timelineParts.filter((p) => p.type !== 'text').length
    : (msg.reasoning ? 1 : 0) + (msg.toolCalls?.length ?? 0);

  // Auto-open while streaming; auto-collapse into a single "Worked for Xs ›" row once finished.
  const [groupOpen, setGroupOpen] = useState(Boolean(msg.streaming));
  useEffect(() => {
    setGroupOpen(Boolean(msg.streaming));
  }, [msg.streaming]);

  const inlineNarration = hasOrderedParts
    ? timelineParts
        .filter((p): p is Extract<ComposerPart, { type: 'text' }> => p.type === 'text')
        .map((p) => p.text)
        .join('')
        .trim()
    : '';
  const fallbackText =
    !msg.streaming && msg.text.trim() && msg.text.trim() !== inlineNarration ? msg.text : '';
  const finalText = hasOrderedParts ? trailingText || fallbackText : msg.text;
  const showActivityGroup = msg.role === 'assistant' && activityCount > 0;

  return (
    <div className={`composer-msg composer-msg-${msg.role}`}>
      {msg.intent && msg.intent !== 'unknown' && <span className="composer-intent">{msg.intent}</span>}
      {msg.compactedCount ? (
        <div className="muted" style={{ fontSize: 10.5, marginBottom: 6 }}>
          Auto-compacted {msg.compactedCount} earlier turn(s) to fit context window.
        </div>
      ) : null}

      {showActivityGroup && (
        <div className="cm-activity">
          <button
            type="button"
            className={`cm-activity-toggle ${groupOpen ? 'cm-activity-toggle-open' : ''}`}
            aria-expanded={groupOpen}
            onClick={() => setGroupOpen((v) => !v)}
          >
            {msg.streaming && (
              <Loader2 size={11} className="spin" style={{ color: 'var(--accent)', flexShrink: 0 }} />
            )}
            <span>{formatWorkedLabel(msg, activityCount)}</span>
            {!msg.streaming && activityCount > 1 && (
              <span className="cm-activity-count">· {activityCount} steps</span>
            )}
            <span className={`cm-chevron ${groupOpen ? 'cm-chevron-open' : ''}`}>
              <ChevronRight size={13} />
            </span>
          </button>
          <div className={`cm-collapse ${groupOpen ? 'cm-collapse-open' : ''}`} aria-hidden={!groupOpen}>
            <div className="cm-collapse-inner">
              <div className="cm-activity-list">
                {hasOrderedParts ? (
                  timelineParts.map((p, i) =>
                    p.type === 'reasoning' ? (
                      <ThinkingTile
                        key={`r-${i}`}
                        text={p.text}
                        active={Boolean(msg.streaming && i === timelineParts.length - 1)}
                      />
                    ) : p.type === 'subagent' ? (
                      <SubagentTile key={p.subagent.subagentId} subagent={p.subagent} />
                    ) : p.type === 'text' ? (
                      p.text.trim() ? (
                        <div key={`tx-${i}`} className="cm-narration">
                          {p.text.trim()}
                        </div>
                      ) : null
                    ) : (
                      <ToolTile key={p.call.id ?? `t-${i}`} tc={p.call} output={p.output} />
                    ),
                  )
                ) : (
                  <>
                    {msg.reasoning && (
                      <ThinkingTile text={msg.reasoning} active={Boolean(msg.streaming)} />
                    )}
                    {hasFallbackActivity &&
                      (msg.toolCalls ?? []).map((tc, i) => (
                        <ToolTile key={tc.id ?? `${tc.name}-${i}`} tc={tc} />
                      ))}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {msg.role === 'assistant' ? (
        finalText ? (
          <OpenUiOutput text={finalText} streaming={msg.streaming} onActionPrompt={onActionPrompt} />
        ) : null
      ) : (
        <div style={{ whiteSpace: 'pre-wrap' }}>{msg.text}</div>
      )}

      {msg.pendingQuestion && onAnswerQuestion && (
        <ComposerQuestionCard question={msg.pendingQuestion} onAnswer={onAnswerQuestion} />
      )}

      {msg.pendingPermission && onPermission && (
        <div
          role="alertdialog"
          aria-label="Tool permission request"
          style={{
            marginTop: 8,
            padding: '8px 10px',
            borderRadius: 8,
            background: 'rgba(251, 191, 36, 0.08)',
            border: '1px solid rgba(251, 191, 36, 0.35)',
            fontSize: 11.5,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, color: '#fbbf24', marginBottom: 4 }}>
            <ShieldAlert size={13} />
            <span>Permission requested: <code>{msg.pendingPermission.tool}</code></span>
          </div>
          <pre style={{ margin: '0 0 8px', fontSize: 10.5, color: 'var(--muted)', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
            {JSON.stringify(msg.pendingPermission.args, null, 2)}
          </pre>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button type="button" className="btn btn-primary" onClick={() => onPermission(msg.pendingPermission!.id, 'allow')}>
              Allow
            </button>
            <button type="button" className="btn" onClick={() => onPermission(msg.pendingPermission!.id, 'always')}>
              Always allow
            </button>
            <button
              type="button"
              className="btn"
              title="Switch this session to Full access (no more approval prompts; secret/SSRF guardrails stay on)"
              style={{ borderColor: 'rgba(248, 113, 113, 0.4)', color: '#fca5a5' }}
              onClick={() => onPermission(msg.pendingPermission!.id, 'full')}
            >
              Full access
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => onPermission(msg.pendingPermission!.id, 'deny')}>
              Deny
            </button>
          </div>
        </div>
      )}

      {msg.role === 'assistant' && !msg.streaming && (
        <div className="composer-meta">
          <button className="composer-copy-btn" onClick={onCopy} aria-label="Copy message">
            {copied ? <Check size={12} /> : <Copy size={12} />}
          </button>
          {msg.meta && <span>{msg.meta}</span>}
          {msg.usage && msg.usage.totalTokens > 0 && (
            <span>{msg.usage.steps} step(s) · {msg.usage.totalTokens} tok</span>
          )}
          {msg.id && <span title={msg.id}>#{msg.id.slice(0, 8)}</span>}
          {msg.agents && msg.agents.length > 0 && (
            <details>
              <summary style={{ cursor: 'pointer' }}>agents</summary>
              <div>{msg.agents.join(' · ')}</div>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
