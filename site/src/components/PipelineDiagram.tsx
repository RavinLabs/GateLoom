import { ArrowDown, ArrowRight, FileCode2, GitBranch, Network, ShieldCheck } from 'lucide-react';

const STAGES = [
  {
    step: '01',
    phase: 'INGEST',
    title: 'GitHub Full-Tree / Paste / Local',
    detail: '8 categories · up to 60 files/scan · 8× parallel · in-memory',
    icon: FileCode2,
    tone: 'text-text border-white/15 bg-white/[0.06]',
    dot: 'bg-white/60',
  },
  {
    step: '02',
    phase: 'PARSE & SCAN',
    title: 'AST + Rules + OSV.dev CVEs',
    detail: 'Exact lines · app-security code · posture checks',
    icon: Network,
    tone: 'text-violet-300 border-violet-400/25 bg-violet-400/10',
    dot: 'bg-violet-400',
  },
  {
    step: '03',
    phase: 'CORRELATE',
    title: 'Cross-File Risk Chains',
    detail: 'CF-001–CF-008 · blast-radius graph across 8 categories',
    icon: GitBranch,
    tone: 'text-red border-red/25 bg-red/10',
    dot: 'bg-red',
  },
  {
    step: '04',
    phase: 'VERIFY & SEAL',
    title: 'Re-Scan + SHA-256 Receipt',
    detail: 'git diff · audit.json · manual_review guardrails',
    icon: ShieldCheck,
    tone: 'text-accent border-accent/25 bg-accent/10',
    dot: 'bg-accent',
  },
] as const;

/** Native frosted liquid-glass pipeline diagram replacing the letterboxed SVG. */
export function PipelineDiagram() {
  return (
    <div className="reveal glass-surface overflow-hidden rounded-2xl p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-accent">
            Deterministic pipeline
          </p>
          <h3 className="mt-1 text-lg font-semibold tracking-tight text-text">
            Four steps, zero code execution
          </h3>
        </div>
        <span className="badge badge-accent">Rules decide</span>
      </div>

      <div className="mt-5 grid gap-2.5">
        {STAGES.map(({ step, phase, title, detail, icon: Icon, tone, dot }, index) => (
          <div key={step}>
            <div className="group flex items-center gap-4 rounded-xl border border-white/[0.09] bg-bg/45 p-3.5 backdrop-blur-md transition-all duration-200 hover:border-white/[0.18] hover:bg-white/[0.05]">
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border ${tone}`}>
                <Icon size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] font-semibold tracking-[0.1em] text-faint">
                    {step} · {phase}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-sm font-semibold text-text">{title}</p>
                <p className="truncate font-mono text-[11px] text-muted">{detail}</p>
              </div>
              <span className={`h-2 w-2 shrink-0 rounded-full opacity-80 ${dot}`} aria-hidden="true" />
            </div>

            {index < STAGES.length - 1 && (
              <div className="flex items-center justify-center py-1 text-accent/55" aria-hidden="true">
                <ArrowDown size={13} />
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-amber/20 bg-amber/[0.05] px-4 py-3 text-xs leading-5 text-muted">
        <p>
          <strong className="font-semibold text-amber">Scope:</strong> Re-verify proves valid syntax, target rule cleared, and zero new configured regressions.
        </p>
        <ArrowRight size={14} className="hidden shrink-0 text-amber/70 sm:block" aria-hidden="true" />
      </div>
    </div>
  );
}
