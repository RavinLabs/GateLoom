import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Bot, Brain, Check, CheckCircle2, ChevronRight, Circle, Copy, FileDiff, FileDown, FileText, Loader2, Minus, ShieldAlert, Wrench, XCircle } from 'lucide-react';
import { OpenUiOutput } from '../../openui/OpenUiOutput.tsx';
import { domToMarkdown, downloadMarkdownFile, exportElementAsPdf } from '../../lib/messageExport.ts';
import { ComposerQuestionCard } from './ComposerQuestionCard.tsx';
import type {
  AgentUsage,
  ComposerFileChange,
  ComposerPart,
  ComposerStepItem,
  ComposerToolCallRecord,
  PendingPermission,
  PendingQuestion,
  PermissionDecision,
  SubagentRecord,
  UserQuestionAnswer,
} from '../../api/apiTypes.ts';
import './composerActivity.css';

export interface ComposerCompaction {
  status: 'running' | 'completed' | 'failed';
  reason: 'auto' | 'overflow' | 'manual';
  count?: number;
  beforeTokens?: number;
  afterTokens?: number;
  summary?: string;
  mode?: 'llm' | 'deterministic';
  error?: string;
}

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
  steps?: ComposerStepItem[];
  fileChanges?: ComposerFileChange[];
  pendingPermission?: PendingPermission | null;
  pendingQuestion?: PendingQuestion | null;
  compactedCount?: number;
  compaction?: ComposerCompaction;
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

function CollapseRegion({ open, children }: { open: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!open) {
      if (el.contains(document.activeElement) && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      el.setAttribute('inert', '');
    } else {
      el.removeAttribute('inert');
    }
  }, [open]);
  return (
    <div ref={ref} className={`cm-collapse ${open ? 'cm-collapse-open' : ''}`}>
      <div className="cm-collapse-inner">{children}</div>
    </div>
  );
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
      <CollapseRegion open={open}>
        <div className="cm-tile-body">{children}</div>
      </CollapseRegion>
    </div>
  );
}

function fileExtBadge(filePath: string): { label: string; color: string; bg: string } {
  const ext = filePath.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'ts' || ext === 'mts' || ext === 'cts') return { label: 'TS', color: '#38bdf8', bg: 'rgba(56,189,248,0.14)' };
  if (ext === 'tsx' || ext === 'jsx') return { label: ext.toUpperCase(), color: '#60a5fa', bg: 'rgba(96,165,250,0.14)' };
  if (ext === 'js' || ext === 'mjs' || ext === 'cjs') return { label: 'JS', color: '#facc15', bg: 'rgba(250,204,21,0.14)' };
  if (ext === 'json') return { label: '{}', color: '#fbbf24', bg: 'rgba(251,191,36,0.12)' };
  if (ext === 'yml' || ext === 'yaml') return { label: 'YML', color: '#f472b6', bg: 'rgba(244,114,182,0.14)' };
  if (ext === 'css' || ext === 'scss') return { label: 'CSS', color: '#a78bfa', bg: 'rgba(167,139,250,0.14)' };
  if (ext === 'py') return { label: 'PY', color: '#4ade80', bg: 'rgba(74,222,128,0.14)' };
  if (ext === 'md') return { label: 'MD', color: '#cbd5e1', bg: 'rgba(148,163,184,0.14)' };
  return { label: 'FILE', color: '#94a3b8', bg: 'rgba(148,163,184,0.12)' };
}

function shortBase(filePath: string): string {
  const parts = filePath.replace(/\\/g, '/').split('/').filter(Boolean);
  return parts[parts.length - 1] ?? filePath;
}

function shortCwd(cwd?: string): string {
  if (!cwd) return '';
  const clean = cwd.replace(/\\/g, '/');
  const parts = clean.split('/').filter(Boolean);
  if (parts.length <= 2) return clean;
  return `~/${parts.slice(-2).join('/')}`;
}

function highlightShellCommand(command: string): ReactNode[] {
  const tokens = command.split(/(\s+)/);
  let expectCmd = true;
  return tokens.map((tok, i) => {
    if (!tok) return null;
    if (/^\s+$/.test(tok)) return tok;
    if (tok === '&&' || tok === '||' || tok === '|' || tok === ';') {
      expectCmd = true;
      return <span key={i} className="cm-tok-op">{tok}</span>;
    }
    if ((tok.startsWith('"') && tok.endsWith('"')) || (tok.startsWith("'") && tok.endsWith("'"))) {
      return <span key={i} className="cm-tok-str">{tok}</span>;
    }
    if (tok.startsWith('-')) {
      return <span key={i} className="cm-tok-flag">{tok}</span>;
    }
    if (expectCmd) {
      expectCmd = false;
      return <span key={i} className="cm-tok-cmd">{tok}</span>;
    }
    return tok;
  });
}

function DiffHunkView({ patch }: { patch: string }) {
  if (!patch.trim()) return <div className="muted">No line changes.</div>;
  const lines = patch.split('\n');
  return (
    <div className="cm-diff-box">
      {lines.map((line, i) => {
        let cls = 'cm-diff-line';
        if (line.startsWith('@@')) cls += ' cm-diff-line-hunk';
        else if (line.startsWith('+++') || line.startsWith('---')) cls += ' cm-diff-line-meta';
        else if (line.startsWith('+')) cls += ' cm-diff-line-add';
        else if (line.startsWith('-')) cls += ' cm-diff-line-del';
        return <div key={i} className={cls}>{line || ' '}</div>;
      })}
    </div>
  );
}

function StepsCard({ steps }: { steps: ComposerStepItem[] }) {
  if (!steps.length) return null;
  return (
    <div className="cm-steps-card" aria-label="Task steps">
      {steps.map((s, i) => (
        <div
          key={`${s.title}-${i}`}
          className={`cm-step-row ${s.status === 'in_progress' ? 'cm-step-row-active' : s.status === 'done' ? 'cm-step-row-done' : ''}`}
        >
          {s.status === 'done' ? (
            <CheckCircle2 size={13} style={{ color: '#4ade80', flexShrink: 0 }} />
          ) : s.status === 'in_progress' ? (
            <Loader2 size={13} className="spin" style={{ color: 'var(--accent)', flexShrink: 0 }} />
          ) : s.status === 'failed' ? (
            <XCircle size={13} style={{ color: '#f87171', flexShrink: 0 }} />
          ) : s.status === 'skipped' ? (
            <Minus size={13} style={{ color: '#94a3b8', flexShrink: 0 }} />
          ) : (
            <Circle size={13} style={{ color: '#64748b', flexShrink: 0 }} />
          )}
          <span>{s.title}</span>
        </div>
      ))}
    </div>
  );
}

function summarizePhases(calls: ComposerToolCallRecord[]): string {
  const labels: string[] = [];
  const has = (fn: (c: ComposerToolCallRecord) => boolean) => calls.some(fn);
  if (has((c) => c.name.includes('read_file') || c.name.includes('search') || c.name.includes('list_'))) labels.push('Explored files');
  if (has((c) => c.name === 'workspace_run_command')) labels.push('ran commands');
  if (has((c) => c.name === 'workspace_write_file' || c.name.includes('patch'))) labels.push('edited files');
  if (has((c) => c.name.includes('scan') || c.name.includes('probe') || c.name.includes('audit'))) labels.push('ran security checks');
  if (labels.length === 0) return '';
  const joined = labels.join(', ');
  return joined.charAt(0).toUpperCase() + joined.slice(1);
}

function collectFileChanges(msg: ComposerMsg): ComposerFileChange[] {
  const byPath = new Map<string, ComposerFileChange>();
  for (const fc of msg.fileChanges ?? []) byPath.set(fc.filePath, fc);
  for (const tc of msg.toolCalls ?? []) {
    if (tc.fileChange) byPath.set(tc.fileChange.filePath, tc.fileChange);
  }
  for (const p of msg.parts ?? []) {
    if (p.type === 'tool' && p.call.fileChange) byPath.set(p.call.fileChange.filePath, p.call.fileChange);
    if (p.type === 'subagent') {
      for (const st of p.subagent.toolCalls) {
        if (st.call.fileChange) byPath.set(st.call.fileChange.filePath, st.call.fileChange);
      }
    }
  }
  return Array.from(byPath.values());
}

function FileChangesCard({ changes }: { changes: ComposerFileChange[] }) {
  const [open, setOpen] = useState(false);
  if (!changes.length) return null;
  const totalAdd = changes.reduce((s, c) => s + c.additions, 0);
  const totalDel = changes.reduce((s, c) => s + c.deletions, 0);
  return (
    <div className="cm-changes-card">
      <div className="cm-changes-bar" onClick={() => setOpen((v) => !v)}>
        <div className="cm-changes-summary">
          <span>{changes.length} file{changes.length === 1 ? '' : 's'} changed</span>
          <span className="cm-diff-add">+{totalAdd}</span>
          <span className="cm-diff-del">-{totalDel}</span>
          <span className={`cm-chevron ${open ? 'cm-chevron-open' : ''}`}>
            <ChevronRight size={13} />
          </span>
        </div>
        <button
          type="button"
          className="cm-review-btn"
          onClick={(e) => {
            e.stopPropagation();
            setOpen((v) => !v);
          }}
        >
          <FileDiff size={12} />
          {open ? 'Hide' : 'Review'}
        </button>
      </div>
      {open && (
        <div className="cm-changes-drawer">
          {changes.map((fc) => {
            const badge = fileExtBadge(fc.filePath);
            return (
              <div key={fc.filePath} className="cm-changes-file">
                <div className="cm-changes-file-head">
                  <span className="cm-file-badge" style={{ color: badge.color, background: badge.bg }}>
                    {badge.label}
                  </span>
                  <span>{shortBase(fc.filePath)}</span>
                  <span className="cm-diff-add">+{fc.additions}</span>
                  <span className="cm-diff-del">-{fc.deletions}</span>
                </div>
                <DiffHunkView patch={fc.patch} />
              </div>
            );
          })}
        </div>
      )}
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
  const cwdLabel = shortCwd(tc.cwd ?? (typeof tc.args?.cwd === 'string' ? tc.args.cwd : undefined));
  const isRead = tc.name === 'workspace_read_file' || tc.name === 'gateloom_github_read_file';
  const isWrite = tc.name === 'workspace_write_file';
  const filePathArg =
    typeof tc.args?.filePath === 'string'
      ? tc.args.filePath
      : typeof tc.args?.path === 'string'
        ? tc.args.path
        : tc.fileChange?.filePath;
  const lineStart = typeof tc.args?.startLine === 'number' ? tc.args.startLine : typeof tc.args?.StartLine === 'number' ? tc.args.StartLine : undefined;
  const lineEnd = typeof tc.args?.endLine === 'number' ? tc.args.endLine : typeof tc.args?.EndLine === 'number' ? tc.args.EndLine : undefined;
  const lineRange = lineStart ? `#L${lineStart}${lineEnd && lineEnd !== lineStart ? `-${lineEnd}` : ''}` : '';
  const badge = filePathArg ? fileExtBadge(filePathArg) : null;
  const hasArgs = Boolean(tc.args && Object.keys(tc.args).length > 0 && !cmdText && !isWrite);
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
          {isWrite && filePathArg && badge ? (
            <>
              <span style={{ color: 'var(--muted)' }}>{tc.fileChange?.isNew ? 'Created' : 'Edited'}</span>
              <span className="cm-file-badge" style={{ color: badge.color, background: badge.bg }}>{badge.label}</span>
              <span style={{ color: 'var(--text)' }}>{shortBase(filePathArg)}</span>
              {tc.fileChange && (
                <>
                  <span className="cm-diff-add">+{tc.fileChange.additions}</span>
                  <span className="cm-diff-del">-{tc.fileChange.deletions}</span>
                </>
              )}
            </>
          ) : isRead && filePathArg && badge ? (
            <>
              <span style={{ color: 'var(--muted)' }}>Analyzed</span>
              <span className="cm-file-badge" style={{ color: badge.color, background: badge.bg }}>{badge.label}</span>
              <span style={{ color: 'var(--text)' }}>{shortBase(filePathArg)}{lineRange ? ` ${lineRange}` : ''}</span>
            </>
          ) : isTerminal && cmdText ? (
            <>
              <span style={{ color: 'var(--muted)' }}>{tc.running ? 'Running' : 'Ran'}</span>
              <span className="cm-thinking-preview" style={{ fontFamily: 'var(--font-mono)', marginLeft: 0 }}>
                {cmdText}
              </span>
              {!tc.running && typeof tc.exitCode === 'number' && (
                <span className={`cm-term-exit ${tc.exitCode === 0 ? 'cm-term-exit-ok' : 'cm-term-exit-err'}`}>
                  exit {tc.exitCode}
                </span>
              )}
            </>
          ) : (
            <>
              <span style={{ color: 'var(--text)' }}>{tc.name}</span>
              <span style={{ color: tc.running ? 'var(--accent)' : tc.ok ? '#4ade80' : '#f87171' }}>
                {tc.running ? 'running' : tc.ok ? 'ok' : 'err'}
              </span>
            </>
          )}
          {!tc.running && <span className="muted" style={{ marginLeft: 'auto', flexShrink: 0 }}>{tc.durationMs}ms</span>}
        </>
      }
    >
      {cmdText && (
        <div className="cm-tile-terminal">
          <div className="cm-term-head">
            <div className="cm-term-cmd-line">
              {cwdLabel && <span className="cm-term-cwd">{cwdLabel}</span>}
              <span className="cm-term-prompt">$</span>
              {highlightShellCommand(cmdText)}
            </div>
            {!tc.running && typeof tc.exitCode === 'number' && (
              <span className={`cm-term-exit ${tc.exitCode === 0 ? 'cm-term-exit-ok' : 'cm-term-exit-err'}`}>
                exit {tc.exitCode}
              </span>
            )}
          </div>
          {output && <pre className="cm-tile-pre">{output}</pre>}
        </div>
      )}
      {isWrite && tc.fileChange?.patch && (
        <div className="cm-tile-section">
          <div className="cm-tile-label">Diff</div>
          <DiffHunkView patch={tc.fileChange.patch} />
        </div>
      )}
      {hasArgs && (
        <div className="cm-tile-section">
          <div className="cm-tile-label">Arguments</div>
          <pre className="cm-tile-args">{JSON.stringify(tc.args, null, 2)}</pre>
        </div>
      )}
      {tc.summary && !isWrite && (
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
      {!tc.summary && !output && !hasArgs && !cmdText && !tc.fileChange?.patch && <div className="muted">No additional output.</div>}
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
          {Array.isArray(subagent.parts) && subagent.parts.length > 0 ? (
            subagent.parts.map((sp, idx) =>
              sp.type === 'reasoning' ? (
                <ThinkingTile
                  key={`${subagent.subagentId}-r-${idx}`}
                  text={sp.text}
                  active={running && idx === subagent.parts!.length - 1}
                />
              ) : sp.type === 'tool' ? (
                <ToolTile
                  key={sp.call.id ?? `${subagent.subagentId}-t-${idx}`}
                  tc={sp.call}
                  output={sp.output}
                />
              ) : null,
            )
          ) : (
            <>
              {subagent.reasoning && <ThinkingTile text={subagent.reasoning} active={running} />}
              {subagent.toolCalls.map((t, idx) => (
                <ToolTile key={t.call.id ?? `${subagent.subagentId}-t-${idx}`} tc={t.call} output={t.output} />
              ))}
            </>
          )}
          {subagent.report && (
            <AnimatedTile
              defaultOpen={false}
              header={
                <>
                  <CheckCircle2 size={11} style={{ color: ok ? '#4ade80' : '#f87171', flexShrink: 0 }} />
                  <span style={{ color: 'var(--text)', fontWeight: 500 }}>Report to main agent</span>
                  <span className="muted" style={{ marginLeft: 'auto', fontSize: 10.5 }}>
                    {subagent.report.length} chars
                  </span>
                </>
              }
            >
              <SubagentReportBody text={subagent.report} />
            </AnimatedTile>
          )}
        </div>
      </AnimatedTile>
    </div>
  );
}

function SubagentGroupTile({
  subagents,
  wallMs,
}: {
  subagents: SubagentRecord[];
  wallMs?: number;
}) {
  const anyRunning = subagents.some((s) => s.status === 'running');
  const okCount = subagents.filter((s) => s.status === 'completed').length;
  const maxChildMs = subagents.reduce((max, s) => Math.max(max, s.durationMs ?? 0), 0);
  const totalMs = wallMs && wallMs > 0 ? wallMs : maxChildMs;
  const statusColor = anyRunning
    ? 'var(--accent)'
    : okCount === subagents.length
      ? '#4ade80'
      : okCount > 0
        ? '#fbbf24'
        : '#f87171';
  const statusLabel = anyRunning ? `${okCount}/${subagents.length} done` : `${okCount}/${subagents.length} done`;
  const timeLabel = totalMs >= 1000 ? `${(totalMs / 1000).toFixed(1)}s` : totalMs > 0 ? `${totalMs}ms` : '';

  return (
    <div className="cm-subagent-group">
      <AnimatedTile
        mono
        defaultOpen={anyRunning}
        header={
          <>
            {anyRunning ? (
              <Loader2 size={11} className="spin" style={{ color: 'var(--accent)', flexShrink: 0 }} />
            ) : (
              <Bot size={12} style={{ color: statusColor, flexShrink: 0 }} />
            )}
            <span style={{ color: 'var(--text)', fontWeight: 600, flexShrink: 0 }}>gateloom_spawn_subagents</span>
            <span className="muted" style={{ fontSize: 10.5, flexShrink: 0 }}>
              · {subagents.length} subagent{subagents.length === 1 ? '' : 's'}
            </span>
            <span style={{ color: statusColor, fontSize: 10.5, flexShrink: 0 }}>· {statusLabel}</span>
            {timeLabel && (
              <span className="muted" style={{ marginLeft: 'auto', flexShrink: 0 }}>{timeLabel}</span>
            )}
          </>
        }
      >
        <div className="cm-subagent-group-body">
          {subagents.map((sa) => (
            <SubagentTile key={sa.subagentId} subagent={sa} />
          ))}
        </div>
      </AnimatedTile>
    </div>
  );
}

type TimelineRenderItem =
  | { kind: 'part'; part: ComposerPart; idx: number }
  | { kind: 'subagent_group'; key: string; subagents: SubagentRecord[]; wallMs?: number };

function groupTimelineParts(parts: ComposerPart[]): TimelineRenderItem[] {
  const items: TimelineRenderItem[] = [];
  let i = 0;
  while (i < parts.length) {
    const p = parts[i];
    if (p.type === 'subagent') {
      const subagents: SubagentRecord[] = [];
      const firstKey = p.subagent.subagentId;
      while (i < parts.length && parts[i].type === 'subagent') {
        subagents.push((parts[i] as Extract<ComposerPart, { type: 'subagent' }>).subagent);
        i += 1;
      }
      let wallMs: number | undefined;
      if (i < parts.length && parts[i].type === 'tool') {
        const nextTool = (parts[i] as Extract<ComposerPart, { type: 'tool' }>).call;
        if (nextTool.name === 'gateloom_spawn_subagents') {
          wallMs = nextTool.durationMs || undefined;
          i += 1;
        }
      }
      items.push({ kind: 'subagent_group', key: `sg-${firstKey}`, subagents, wallMs });
      continue;
    }
    items.push({ kind: 'part', part: p, idx: i });
    i += 1;
  }
  return items;
}

function formatCompactTok(n?: number): string {
  if (!n || n <= 0) return '0';
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

function SubagentMarkdownReport({ text }: { text: string }) {
  const [html, setHtml] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void Promise.all([import('marked'), import('dompurify')]).then(async ([{ marked }, domp]) => {
      marked.setOptions({ gfm: true, breaks: false });
      const raw = await marked.parse(text);
      const clean = domp.default.sanitize(raw);
      if (active) setHtml(clean);
    });
    return () => {
      active = false;
    };
  }, [text]);
  if (html === null) {
    return <pre className="cm-sub-report-raw">{text}</pre>;
  }
  return <div className="cm-sub-report-md" dangerouslySetInnerHTML={{ __html: html }} />;
}

function SubagentReportBody({ text }: { text: string }) {
  if (/^\s*root\s*=\s*Stack\s*\(/.test(text)) {
    return <OpenUiOutput text={text} />;
  }
  return <SubagentMarkdownReport text={text} />;
}

function CompactionDivider({ compaction, fallbackCount }: { compaction?: ComposerCompaction; fallbackCount?: number }) {
  const [open, setOpen] = useState(false);
  if (!compaction && !fallbackCount) return null;
  const status = compaction?.status ?? 'completed';
  const isRunning = status === 'running';
  const isFailed = status === 'failed';
  const canExpand = Boolean(compaction?.summary && !isRunning);
  const label = isRunning
    ? 'Compacting context…'
    : isFailed
      ? `Compaction failed${compaction?.error ? ` · ${compaction.error}` : ''}`
      : compaction?.beforeTokens && compaction?.afterTokens
        ? `Compacted · ${formatCompactTok(compaction.beforeTokens)} → ${formatCompactTok(compaction.afterTokens)} tok${compaction.count ? ` · ${compaction.count} msg(s)` : ''}`
        : `Compacted ${compaction?.count ?? fallbackCount} earlier turn(s)`;
  return (
    <div className={`cm-compaction cm-compaction-${status}`}>
      <button
        type="button"
        className="cm-compaction-bar"
        onClick={() => canExpand && setOpen((v) => !v)}
        disabled={!canExpand}
        title={canExpand ? 'Toggle compaction checkpoint summary' : undefined}
      >
        <span className="cm-compaction-rule" aria-hidden="true" />
        <span className="cm-compaction-label">
          {label}
          {canExpand && <span className="cm-compaction-caret">{open ? ' ▾' : ' ▸'}</span>}
        </span>
        <span className="cm-compaction-rule" aria-hidden="true" />
      </button>
      {canExpand && open && (
        <div className="cm-compaction-body">
          <pre className="cm-compaction-summary">{compaction!.summary}</pre>
        </div>
      )}
    </div>
  );
}

export function ComposerMessage({ msg, copied, onCopy, onPermission, onAnswerQuestion, onActionPrompt }: ComposerMessageProps) {
  const outputRef = useRef<HTMLDivElement>(null);
  const [localCopied, setLocalCopied] = useState(false);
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
  const allCalls = hasOrderedParts
    ? timelineParts.filter((p): p is Extract<ComposerPart, { type: 'tool' }> => p.type === 'tool').map((p) => p.call)
    : msg.toolCalls ?? [];
  const phaseSummary = summarizePhases(allCalls);
  const resolvedSteps = (msg.steps ?? []).map((s) =>
    !msg.streaming && s.status === 'in_progress' ? { ...s, status: 'done' as const } : s
  );
  const doneSteps = resolvedSteps.filter((s) => s.status === 'done').length;
  const fileChanges = msg.role === 'assistant' ? collectFileChanges(msg) : [];

  return (
    <div className={`composer-msg composer-msg-${msg.role}`}>
      {msg.intent && msg.intent !== 'unknown' && <span className="composer-intent">{msg.intent}</span>}
      {(msg.compaction || msg.compactedCount) ? (
        <CompactionDivider compaction={msg.compaction} fallbackCount={msg.compactedCount} />
      ) : null}

      {msg.role === 'assistant' && resolvedSteps.length > 0 && (
        <StepsCard steps={resolvedSteps} />
      )}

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
            {resolvedSteps.length > 0 ? (
              <span className="cm-activity-count">· {doneSteps}/{resolvedSteps.length} steps</span>
            ) : !msg.streaming && activityCount > 1 ? (
              <span className="cm-activity-count">· {activityCount} steps</span>
            ) : null}
            {phaseSummary && <span className="cm-phase-summary">{phaseSummary}</span>}
            <span className={`cm-chevron ${groupOpen ? 'cm-chevron-open' : ''}`}>
              <ChevronRight size={13} />
            </span>
          </button>
          <CollapseRegion open={groupOpen}>
            <div className="cm-activity-list">
                {hasOrderedParts ? (
                  groupTimelineParts(timelineParts).map((item) => {
                    if (item.kind === 'subagent_group') {
                      return (
                        <SubagentGroupTile
                          key={item.key}
                          subagents={item.subagents}
                          wallMs={item.wallMs}
                        />
                      );
                    }
                    const p = item.part;
                    const i = item.idx;
                    return p.type === 'reasoning' ? (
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
                    );
                  })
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
          </CollapseRegion>
        </div>
      )}

      {msg.role === 'assistant' ? (
        finalText ? (
          <div ref={outputRef} className="cm-final-output">
            <OpenUiOutput text={finalText} streaming={msg.streaming} onActionPrompt={onActionPrompt} />
          </div>
        ) : null
      ) : (
        <>
          <div style={{ whiteSpace: 'pre-wrap' }}>{msg.text}</div>
          <div className="composer-meta" style={{ justifyContent: 'flex-end', marginTop: 4 }}>
            <button
              type="button"
              className="composer-copy-btn"
              onClick={() => {
                if (navigator.clipboard?.writeText) {
                  void navigator.clipboard.writeText(msg.text).then(() => {
                    setLocalCopied(true);
                    setTimeout(() => setLocalCopied(false), 1600);
                  });
                } else {
                  onCopy();
                }
              }}
              title="Copy prompt"
              aria-label="Copy prompt"
            >
              {copied || localCopied ? <Check size={12} /> : <Copy size={12} />}
            </button>
          </div>
        </>
      )}

      {msg.role === 'assistant' && fileChanges.length > 0 && (
        <FileChangesCard changes={fileChanges} />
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
          <button
            type="button"
            className="composer-copy-btn"
            onClick={() => {
              const md = domToMarkdown(outputRef.current, finalText || msg.text);
              if (md && navigator.clipboard?.writeText) {
                void navigator.clipboard.writeText(md).then(() => {
                  setLocalCopied(true);
                  setTimeout(() => setLocalCopied(false), 1600);
                });
              } else {
                onCopy();
              }
            }}
            title="Copy as Markdown"
            aria-label="Copy message"
          >
            {copied || localCopied ? <Check size={12} /> : <Copy size={12} />}
          </button>
          <button
            type="button"
            className="composer-copy-btn"
            onClick={() => {
              const md = domToMarkdown(outputRef.current, finalText || msg.text);
              if (md) downloadMarkdownFile(md, `gateloom-${(msg.id ?? 'report').slice(0, 8)}.md`);
            }}
            title="Export as Markdown (.md)"
            aria-label="Export as Markdown"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10 }}
          >
            <FileText size={11} /> MD
          </button>
          <button
            type="button"
            className="composer-copy-btn"
            onClick={() => {
              exportElementAsPdf(outputRef.current, `GateLoom Report ${(msg.id ?? '').slice(0, 8)}`.trim());
            }}
            title="Export exact visual layout as PDF"
            aria-label="Export as PDF"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10 }}
          >
            <FileDown size={11} /> PDF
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
