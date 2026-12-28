import { Check, Copy } from 'lucide-react';

export interface ComposerMsg {
  id?: string;
  sessionId?: string;
  ts?: number;
  role: 'user' | 'assistant';
  text: string;
  intent?: string;
  meta?: string;
  agents?: string[];
}

interface ComposerMessageProps {
  msg: ComposerMsg;
  copied: boolean;
  onCopy: () => void;
}

export function ComposerMessage({ msg, copied, onCopy }: ComposerMessageProps) {
  return (
    <div className={`composer-msg composer-msg-${msg.role}`}>
      {msg.intent && <span className="composer-intent">{msg.intent}</span>}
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
