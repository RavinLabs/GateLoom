import { Brain, Check, Copy, Loader2, ShieldAlert, Wrench } from 'lucide-react';
import { MarkdownText } from './MarkdownText.tsx';
import type {
  AgentUsage,
  ComposerPart,
  ComposerToolCallRecord,
  PendingPermission,
  PermissionDecision,
} from '../apiTypes.ts';
export interface ComposerMsg {
  id?: string;
  sessionId?: string;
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
  compactedCount?: number;
  usage?: AgentUsage;
  streaming?: boolean;
}
interface ComposerMessageProps {
  msg: ComposerMsg;
  copied: boolean;
  onCopy: () => void;
  onPermission?: (id: string, decision: PermissionDecision) => void;
}
function renderToolPart(tc: ComposerToolCallRecord, output?: string, key?: string | number) {
  return (
    <details
      key={key ?? tc.id ?? tc.name}
      open={Boolean(tc.running && output)}
      style={{
        background: 'var(--bg)',
        border: '1px solid var(--border)',
        borderRadius: 6,
        padding: '4px 8px',
        fontSize: 11.5,
        fontFamily: 'var(--font-mono)',
        marginBottom: 6,
      }}
    >
      <summary style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
        {tc.running ? (
          <Loader2 size={11} className="spin" style={{ color: 'var(--accent)', flexShrink: 0 }} />
        ) : (
          <Wrench size={11} style={{ color: tc.ok ? '#4ade80' : '#f87171', flexShrink: 0 }} />
        )}
        <span style={{ color: 'var(--text)' }}>{tc.name}</span>
        <span style={{ color: tc.running ? 'var(--accent)' : tc.ok ? '#4ade80' : '#f87171' }}>
          {tc.running ? 'running' : tc.ok ? 'ok' : 'err'}
        </span>
        {!tc.running && <span className="muted" style={{ marginLeft: 'auto' }}>{tc.durationMs}ms</span>}
      </summary>
      {tc.summary && (
        <div className="muted" style={{ marginTop: 4, wordBreak: 'break-word' }}>
          {tc.summary}
        </div>
      )}
      {output && (
        <pre
          style={{
            margin: '6px 0 2px',
            padding: '6px 8px',
            borderRadius: 4,
            background: '#0b0e14',
            color: '#cbd5e1',
            fontSize: 10.5,
            maxHeight: 200,
            overflow: 'auto',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        >
          {output}
        </pre>
      )}
    </details>
  );
}
export function ComposerMessage({ msg, copied, onCopy, onPermission }: ComposerMessageProps) {
  const hasOrderedParts = Array.isArray(msg.parts) && msg.parts.length > 0;
  return (
    <div className={`composer-msg composer-msg-${msg.role}`}>
      {msg.intent && msg.intent !== 'unknown' && <span className="composer-intent">{msg.intent}</span>}
      {msg.compactedCount ? (
        <div className="muted" style={{ fontSize: 10.5, marginBottom: 6 }}>
          Auto-compacted {msg.compactedCount} earlier turn(s) to fit context window.
        </div>
      ) : null}

      {hasOrderedParts ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {msg.parts!.map((p, i) => {
            if (p.type === 'reasoning') {
              return (
                <details
                  key={`r-${i}`}
                  open={msg.streaming && i === msg.parts!.length - 1}
                  style={{
                    background: 'var(--bg)',
                    border: '1px solid var(--border)',
                    borderRadius: 6,
                    padding: '5px 9px',
                    marginBottom: 4,
                    fontSize: 11.5,
                  }}
                >
                  <summary style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, color: 'var(--muted)' }}>
                    <Brain size={12} style={{ color: 'var(--accent)' }} />
                    <span>{msg.streaming && i === msg.parts!.length - 1 ? 'Thinking…' : 'Thinking'}</span>
                  </summary>
                  <div style={{ marginTop: 5, whiteSpace: 'pre-wrap', color: 'var(--muted)', lineHeight: 1.45 }}>
                    {p.text}
                  </div>
                </details>
              );
            }
            if (p.type === 'tool') {
              return renderToolPart(p.call, p.output, p.call.id ?? `t-${i}`);
            }
            return (
              <div key={`x-${i}`}>
                <MarkdownText text={p.text} />
              </div>
            );
          })}
        </div>
      ) : (
        <>
          {msg.reasoning && (
            <details
              open={msg.streaming}
              style={{
                background: 'var(--bg)',
                border: '1px solid var(--border)',
                borderRadius: 6,
                padding: '5px 9px',
                marginBottom: 8,
                fontSize: 11.5,
              }}
            >
              <summary style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, color: 'var(--muted)' }}>
                <Brain size={12} style={{ color: 'var(--accent)' }} />
                <span>{msg.streaming ? 'Thinking…' : 'Thinking'}</span>
              </summary>
              <div style={{ marginTop: 5, whiteSpace: 'pre-wrap', color: 'var(--muted)', lineHeight: 1.45 }}>
                {msg.reasoning}
              </div>
            </details>
          )}
          {msg.toolCalls && msg.toolCalls.length > 0 && (
            <div className="composer-tool-calls" style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 8 }}>
              {msg.toolCalls.map((tc, i) => renderToolPart(tc, undefined, tc.id ?? `${tc.name}-${i}`))}
            </div>
          )}
          {msg.role === 'assistant' ? (
            msg.text ? <MarkdownText text={msg.text} /> : <div>{msg.streaming ? '…' : ''}</div>
          ) : (
            <div style={{ whiteSpace: 'pre-wrap' }}>{msg.text}</div>
          )}
        </>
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
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="btn btn-primary" onClick={() => onPermission(msg.pendingPermission!.id, 'allow')}>
              Allow
            </button>
            <button type="button" className="btn" onClick={() => onPermission(msg.pendingPermission!.id, 'always')}>
              Always allow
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
