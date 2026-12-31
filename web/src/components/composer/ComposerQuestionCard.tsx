import { useState } from 'react';
import { HelpCircle } from 'lucide-react';
import type { PendingQuestion, UserQuestionAnswer } from '../../api/apiTypes.ts';

interface ComposerQuestionCardProps {
  question: PendingQuestion;
  onAnswer: (id: string, answer: UserQuestionAnswer) => void;
}

/**
 * Interactive mid-loop MCQ + custom-answer card emitted by `gateloom_ask_user`.
 * Supports single-select or multi-select chips, highlights recommended option,
 * and allows typing any custom answer directly.
 */
export function ComposerQuestionCard({ question, onAnswer }: ComposerQuestionCardProps) {
  const [selected, setSelected] = useState<string[]>(
    question.recommended && question.options.includes(question.recommended) ? [question.recommended] : [],
  );
  const [custom, setCustom] = useState('');

  const toggle = (opt: string) => {
    if (question.multiSelect) {
      setSelected((prev) => (prev.includes(opt) ? prev.filter((x) => x !== opt) : [...prev, opt]));
    } else {
      setSelected([opt]);
    }
  };

  const canSubmit = selected.length > 0 || custom.trim().length > 0;
  const submit = () => {
    if (!canSubmit) return;
    onAnswer(question.id, {
      selected: selected.length > 0 ? selected : undefined,
      custom: custom.trim() || undefined,
    });
  };

  return (
    <div
      role="dialog"
      aria-label="Agent question"
      style={{
        marginTop: 8,
        padding: '10px 12px',
        borderRadius: 10,
        background: 'rgba(56, 189, 248, 0.06)',
        border: '1px solid rgba(56, 189, 248, 0.35)',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        fontSize: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, color: '#e0f2fe' }}>
        <HelpCircle size={13} style={{ color: '#38bdf8', flexShrink: 0 }} />
        <span>{question.question}</span>
      </div>
      {question.options.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {question.options.map((opt) => {
            const active = selected.includes(opt);
            const isRec = question.recommended === opt;
            return (
              <button
                key={opt}
                type="button"
                aria-pressed={active}
                onClick={() => toggle(opt)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '5px 10px',
                  borderRadius: 8,
                  fontSize: 11.5,
                  fontWeight: active ? 600 : 500,
                  cursor: 'pointer',
                  border: `1px solid ${active ? 'rgba(56, 189, 248, 0.7)' : 'var(--border)'}`,
                  background: active ? 'rgba(56, 189, 248, 0.18)' : 'rgba(255, 255, 255, 0.03)',
                  color: active ? '#e0f2fe' : 'var(--muted)',
                  transition: 'background 0.14s ease, border-color 0.14s ease, color 0.14s ease',
                }}
              >
                <span>{opt}</span>
                {isRec && (
                  <span style={{ fontSize: 9.5, color: '#7dd3fc', opacity: 0.9 }}>recommended</span>
                )}
              </button>
            );
          })}
        </div>
      )}
      <input
        type="text"
        aria-label="Custom answer"
        placeholder="Or type a custom answer…"
        value={custom}
        onChange={(e) => setCustom(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            submit();
          }
        }}
        style={{
          width: '100%',
          boxSizing: 'border-box',
          padding: '6px 9px',
          borderRadius: 7,
          border: '1px solid var(--border)',
          background: 'rgba(2, 6, 23, 0.75)',
          color: 'var(--text)',
          fontSize: 12,
          outline: 'none',
        }}
      />
      <div style={{ display: 'flex', gap: 6 }}>
        <button type="button" className="btn btn-primary" disabled={!canSubmit} onClick={submit}>
          Submit
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => onAnswer(question.id, { skipped: true })}
        >
          Skip
        </button>
      </div>
    </div>
  );
}
