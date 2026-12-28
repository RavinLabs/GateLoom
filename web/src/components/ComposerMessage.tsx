import { Brain, Check, Copy, Loader2, Wrench } from 'lucide-react';
import type { AgentUsage, ComposerToolCallRecord } from '../apiTypes.ts';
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
  usage?: AgentUsage;
  streaming?: boolean;
}
interface ComposerMessageProps {
  msg: ComposerMsg;
  copied: boolean;
  onCopy: () => void;
}
export function ComposerMessage({ msg, copied, onCopy }: ComposerMessageProps) {
  return (
    <div className={`composer-msg composer-msg-${msg.role}`}>
      {msg.intent && msg.intent !== 'unknown' && <span className="composer-intent">{msg.intent}</span>}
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
          {msg.toolCalls.map((tc, i) => (
            <details
              key={tc.id ?? `${tc.name}-${i}`}
              style={{
                background: 'var(--bg)',
                border: '1px solid var(--border)',
                borderRadius: 6,
                padding: '4px 8px',
                fontSize: 11.5,
                fontFamily: 'var(--font-mono)',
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
              <div className="muted" style={{ marginTop: 4, wordBreak: 'break-word' }}>
                {tc.summary || JSON.stringify(tc.args)}
              </div>
            </details>
          ))}
        </div>
      )}
      <div style={{ whiteSpace: 'pre-wrap' }}>{msg.text || (msg.streaming ? '…' : '')}</div>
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
