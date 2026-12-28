import { Check, Copy, Wrench } from 'lucide-react';
import type { ComposerToolCallRecord } from '../apiTypes.ts';
export interface ComposerMsg {
  id?: string;
  sessionId?: string;
  ts?: number;
  role: 'user' | 'assistant';
  text: string;
  intent?: string;
  meta?: string;
  agents?: string[];
  toolCalls?: ComposerToolCallRecord[];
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
      {msg.toolCalls && msg.toolCalls.length > 0 && (
        <div className="composer-tool-calls" style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 8 }}>
          {msg.toolCalls.map((tc, i) => (
            <details
              key={`${tc.name}-${i}`}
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
                <Wrench size={11} style={{ color: tc.ok ? '#4ade80' : '#f87171', flexShrink: 0 }} />
                <span style={{ color: 'var(--text)' }}>{tc.name}</span>
                <span style={{ color: tc.ok ? '#4ade80' : '#f87171' }}>{tc.ok ? 'ok' : 'err'}</span>
                <span className="muted" style={{ marginLeft: 'auto' }}>{tc.durationMs}ms</span>
              </summary>
              <div className="muted" style={{ marginTop: 4, wordBreak: 'break-word' }}>
                {tc.summary}
              </div>
            </details>
          ))}
        </div>
      )}
      {msg.text}
      {msg.role === 'assistant' && (
        <div className="composer-meta">
          <button className="composer-copy-btn" onClick={onCopy} aria-label="Copy message">
            {copied ? <Check size={12} /> : <Copy size={12} />}
          </button>
          {msg.meta && <span>{msg.meta}</span>}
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
