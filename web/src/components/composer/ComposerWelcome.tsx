import {
  Activity,
  ArrowRight,
  FileDiff,
  GitBranch,
  History,
  Radar,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import './composerWelcome.css';

interface ComposerWelcomeProps {
  busy: boolean;
  onSend: (prompt: string) => void;
}

const STEPS = [
  {
    num: '01',
    label: 'Scan',
    desc: 'Reads up to 20 prioritized files across 8 categories (CI/CD, Docker, K8s, IaC, Serverless, Packages, Secrets, Governance) in memory.',
  },
  {
    num: '02',
    label: 'Correlate',
    desc: 'Connects findings into cross-file blast-radius chains (e.g. CF-001 secret exposure).',
  },
  {
    num: '03',
    label: 'Verify',
    desc: 'Generates minimal diffs, re-scans for 0 regressions, and seals a SHA-256 audit trail.',
  },
];

const STARTERS = [
  {
    icon: Radar,
    tint: '#7dd3fc',
    title: 'Scan a repository',
    desc: 'Run deterministic security rules and cross-file correlation on your active workspace or repo.',
    prompt: 'Scan my workspace',
  },
  {
    icon: GitBranch,
    tint: '#fbbf24',
    title: 'Explain risks & chains',
    desc: 'Break down open critical/high findings and trace how workflow issues reach containers.',
    prompt: 'Explain the open critical/high findings and trace any cross-file risk chains from CI/CD to containers.',
  },
  {
    icon: FileDiff,
    tint: '#4ade80',
    title: 'Generate verified patch',
    desc: 'Export minimal unified diffs that pass re-verification with zero new regressions.',
    prompt: 'Export verified diff',
  },
  {
    icon: Activity,
    tint: '#c4b5fd',
    title: 'System doctor',
    desc: 'Check GitHub App connection, scanner engine, active LLM mode, and local DB health.',
    prompt: 'System doctor',
  },
];

export function ComposerWelcome({ busy, onSend }: ComposerWelcomeProps) {
  return (
    <div className="cw-root">
      <div className="cw-header">
        <img src="/logo.svg" alt="GateLoom" width={46} height={46} className="cw-logo" />
        <h2 className="cw-title">What should GateLoom inspect?</h2>
        <p className="cw-subtitle">
          Universal cross-file verifier across 8 categories (<code>CI/CD</code>, <code>Docker</code>, <code>K8s</code>, <code>IaC</code>, <code>Serverless</code>, <code>Packages</code>, <code>Secrets</code>, <code>Governance</code>). Ask in plain language or pick a task below.
        </p>
      </div>

      <div className="cw-steps" aria-label="How GateLoom works">
        {STEPS.map((s) => (
          <div key={s.num} className="cw-step">
            <div className="cw-step-top">
              <span className="cw-step-num">{s.num}</span>
              <span>{s.label}</span>
            </div>
            <span className="cw-step-desc">{s.desc}</span>
          </div>
        ))}
      </div>

      <div className="cw-grid" role="group" aria-label="Starter workflows">
        {STARTERS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.title}
              type="button"
              className="cw-card"
              disabled={busy}
              onClick={() => onSend(item.prompt)}
            >
              <span
                className="cw-card-icon"
                style={{
                  color: item.tint,
                  borderColor: `${item.tint}44`,
                  background: `${item.tint}12`,
                }}
              >
                <Icon size={15} />
              </span>
              <span className="cw-card-body">
                <span className="cw-card-title">
                  {item.title}
                  <ArrowRight size={13} className="cw-card-arrow" />
                </span>
                <span className="cw-card-desc">{item.desc}</span>
                <span className="cw-card-prompt">“{item.prompt}”</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="cw-footer">
        <div className="cw-quick-links">
          <button type="button" className="composer-chip" disabled={busy} onClick={() => onSend('Explain CF-001')}>
            <Sparkles size={11} style={{ marginRight: 5 }} /> Explain CF-001
          </button>
          <button type="button" className="composer-chip" disabled={busy} onClick={() => onSend('Scan history')}>
            <History size={11} style={{ marginRight: 5 }} /> Scan history
          </button>
          <button type="button" className="composer-chip" disabled={busy} onClick={() => onSend('Show audit summary')}>
            <ShieldCheck size={11} style={{ marginRight: 5 }} /> Audit summary
          </button>
        </div>
        <span className="cw-hint">
          Type <kbd>/</kbd> for commands · Paste any GitHub URL to scan
        </span>
      </div>
    </div>
  );
}
