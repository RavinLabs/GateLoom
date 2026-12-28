import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import {
  discoverLlmModels,
  postComposer,
  type ScanListItem,
  type ScanRun,
} from '../api.ts';
import { computeContextStats, formatTokens } from '../contextStats.ts';
import { buildLlmOverride, PROVIDER_PRESETS, type Effort, type GateLoomSettings } from '../settings.ts';
import { slotModelForEffort } from '../modelCatalog.ts';
import { ComposerDock, type Attachment } from './ComposerDock.tsx';
import { ComposerMessage, type ComposerMsg } from './ComposerMessage.tsx';
import { ContextRing } from './ContextPanel.tsx';
import { type ComposerWorkspaceKind } from './ComposerSidebar.tsx';
import { loadSessions, newSessionId, saveSessions, titleFor, transcriptMarkdown, type ComposerSession } from '../composerSessions.ts';
import './composer.css';
interface ComposerPanelProps {
  initialWorkspace?: 'github' | 'mine' | 'local' | 'paste';
  run: ScanRun | null;
  history: ScanListItem[];
  settings: GateLoomSettings;
  llmKey: string;
  onSelectModel: (model: string) => void;
  onRunLoaded: (run: ScanRun) => void;
  onOpenScan: (id: string) => void;
  onRefreshHistory: () => void;
  onScanFiles: (files: Array<{ path: string; content: string }>, sessionId?: string) => Promise<ScanRun>;
  onOpenContext?: () => void;
  onMessageStats?: (count: number, chars: number) => void;
}
const QUICK_PROMPTS = ['Scan my workspace', 'Explain CF-001', 'What did you find?', 'Export verified diff', 'Scan history', 'System doctor'];
export function ComposerPanel({ initialWorkspace,
  run,
  history,
  settings,
  llmKey,
  onSelectModel,
  onRunLoaded,
  onOpenScan,
  onRefreshHistory,
  onScanFiles,
  onOpenContext,
  onMessageStats,
}: ComposerPanelProps) {
  const [sessions, setSessions] = useState<ComposerSession[]>(() => loadSessions());
  const [currentSessionId, setCurrentSessionId] = useState<string>(() => sessions[0]?.id ?? newSessionId());
  const [messages, setMessages] = useState<ComposerMsg[]>(() => sessions.find((s) => s.id === currentSessionId)?.messages ?? []);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [wsKind, setWsKind] = useState<ComposerWorkspaceKind>(initialWorkspace && initialWorkspace !== 'paste' ? initialWorkspace : 'none');
  const [wsValue, setWsValue] = useState('');
  const [log, setLog] = useState<string[]>(['$ gateloom composer ready', '$ native gh + server tools linked']);
  const [effort, setEffort] = useState<Effort>('medium');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [models, setModels] = useState<string[]>(() =>
    [...new Set([settings.model, settings.fastModel, settings.strongModel].filter(Boolean))]
  );
  const [discovering, setDiscovering] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busy]);
  useEffect(() => {
    if (messages.length === 0) return;
    const existing = sessions.find((s) => s.id === currentSessionId);
    const updated: ComposerSession = {
      id: currentSessionId,
      title: titleFor(messages),
      createdAt: existing?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
      messages,
    };
    const next = [updated, ...sessions.filter((s) => s.id !== currentSessionId)].slice(0, 20);
    saveSessions(next);
    setSessions(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, currentSessionId]);
  function startNewSession() {
    setCurrentSessionId(newSessionId());
    setMessages([]);
    appendLog('$ new composer session started', 'cmd');
  }
  function selectSession(id: string) {
    const found = sessions.find((s) => s.id === id) ?? loadSessions().find((s) => s.id === id);
    if (!found) return;
    setCurrentSessionId(id);
    setMessages(found.messages);
    appendLog(`$ resumed session: ${found.title}`, 'cmd');
  }
  function exportCurrentSession() {
    const session: ComposerSession = {
      id: currentSessionId,
      title: titleFor(messages),
      createdAt: sessions.find((s) => s.id === currentSessionId)?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
      messages,
    };
    const blob = new Blob([transcriptMarkdown(session)], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gateloom-session-${session.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
    appendLog(`$ exported transcript ${session.id}.md`, 'ok');
  }
  useEffect(() => {
    if (messages.some((m) => !m.id)) {
      setMessages((prev) =>
        prev.map((m, i) =>
          m.id ? m : { ...m, id: `${currentSessionId}-m${i}`, sessionId: currentSessionId, ts: m.ts ?? Date.now() }
        )
      );
    }
  }, [messages, currentSessionId]);
  function appendLog(line: string, cls?: string) {
    setLog((l) => [...l.slice(-60), cls ? `\u0001${cls}\u0001${line}` : line]);
  }
  function workspaceTarget(): string | null {
    if (wsKind === 'github' && wsValue.trim()) return wsValue.trim();
    if (wsKind === 'mine' && wsValue) return `https://github.com/${wsValue}`;
    if (wsKind === 'local' && wsValue.trim()) return wsValue.trim();
    return null;
  }
  async function discoverModels() {
    setDiscovering(true);
    try {
      const list = await discoverLlmModels(settings.baseUrl, llmKey);
      setModels([...new Set([settings.model, ...list])]);
      appendLog(`discovered ${list.length} model(s)`, 'ok');
    } catch (e) {
      appendLog(`discover failed: ${e instanceof Error ? e.message : 'error'}`, 'err');
    } finally {
      setDiscovering(false);
    }
  }
  function applyRun(run: ScanRun, intent: string, started: number, toolCalls?: ComposerMsg['toolCalls']) {
    const secs = ((performance.now() - started) / 1000).toFixed(1);
    const meta = `${intent} · ${run.agents.length} agents · ${secs}s`;
    setMessages((m) => [
      ...m,
      {
        role: 'assistant',
        text: `Scan ${run.id} complete — ${run.summary.totalFindings} finding(s), ${run.summary.fixedVerified} verified fix(es), ${run.summary.manualReview} manual review. Audit chain ${run.auditChainValid ? 'VALID' : 'BROKEN'}. Open Findings/Diff views for detail.`,
        intent,
        meta,
        agents: run.agents.map((a) => a.name),
        toolCalls,
      },
    ]);
    appendLog(`scan ${run.id} completed — ${run.summary.totalFindings} finding(s)`, 'ok');
    onRunLoaded(run);
  }
  async function send(raw?: string) {
    const text = (raw ?? input).trim();
    if (busy || (!text && attachments.length === 0)) return;
    setInput('');
    const started = performance.now();
    // Attached config files: scan them directly through the composer pipeline path.
    const textFiles = attachments.filter((a) => !a.isImage && a.content.trim().length > 0);
    if (attachments.length > 0) {
      const names = attachments.map((a) => a.name).join(', ');
      setMessages((m) => [...m, { role: 'user', text: text || `Scan attached files: ${names}` }]);
      appendLog(`$ composer: attached ${names}`, 'cmd');
      setAttachments([]);
      if (textFiles.length === 0) {
        setMessages((m) => [...m, { role: 'assistant', text: 'Images are attached for context only — GateLoom scans config text files (Dockerfile, compose YAML, workflows). Attach those to run a scan.' }]);
        return;
      }
      setBusy(true);
      try {
        const run = await onScanFiles(textFiles.map((a) => ({ path: a.name, content: a.content })), currentSessionId);
        applyRun(run, 'scan_files', started);
      } catch (e) {
        appendLog(`error: ${e instanceof Error ? e.message : 'scan failed'}`, 'err');
      } finally {
        setBusy(false);
        onRefreshHistory();
      }
      return;
    }
    if (!text) return;
    setMessages((m) => [...m, { role: 'user', text }]);
    appendLog(`$ composer: ${text}`, 'cmd');
    let effective = text.replace(/^!/, '');
    const hasTarget = /https:\/\/github\.com\/|(?:[A-Za-z]:\\)|(?:\/[\w.\-]+)+/.test(effective);
    const target = workspaceTarget();
    if (!hasTarget && target && /\b(scan|check|run|analyze|inspect)\b/i.test(effective)) {
      effective = `${effective} ${target}`;
      appendLog(`$ workspace context applied: ${target}`);
    }
    setBusy(true);
    try {
      const token = sessionStorage.getItem('gateloom-github-token') ?? undefined;
      const res = await postComposer(effective, {
        githubToken: token,
        llm: buildLlmOverride(settings, llmKey, effort),
        sessionId: currentSessionId,
      });
      if (res.scan) {
        applyRun(res.scan, res.intent.kind, started, res.toolCalls);
      } else {
        const secs = ((performance.now() - started) / 1000).toFixed(1);
        const toolMeta = res.toolCalls?.length ? ` · ${res.toolCalls.length} tool call(s)` : '';
        setMessages((m) => [
          ...m,
          {
            role: 'assistant',
            text: res.reply,
            intent: res.intent.kind,
            meta: `${res.intent.kind}${toolMeta} · ${secs}s`,
            toolCalls: res.toolCalls,
          },
        ]);
      }
      appendLog(`intent=${res.intent.kind}`, 'ok');
      if (res.downloadUrl) appendLog(`download: ${res.downloadUrl}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Composer request failed';
      setMessages((m) => [...m, { role: 'assistant', text: `Error: ${msg}` }]);
      appendLog(`error: ${msg}`, 'err');
    } finally {
      setBusy(false);
      onRefreshHistory();
    }
  }
  async function copyMessage(idx: number, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1600);
    } catch {
      setCopiedIdx(null);
    }
  }
  const files = run?.files ?? [];
  const empty = messages.length === 0;
  const messageChars = useMemo(() => messages.reduce((sum, m) => sum + m.text.length, 0), [messages]);
  const ctxStats = useMemo(() => computeContextStats(run, messages.length, messageChars), [run, messages.length, messageChars]);
  useEffect(() => {
    onMessageStats?.(messages.length, messageChars);
  }, [messages.length, messageChars, onMessageStats]);
  const sessionTitle = run ? `${run.sourceRef.replace(/^https:\/\/github\.com\//, '').replace(/^local:/, '')}` : 'New session';
  return (
    <div className="composer-layout">
      <div className="composer-topbar">
        <div className="composer-tab-row">
          <div className="composer-session-tab">
            <img src="/logo.svg" alt="" width={14} height={14} className="composer-tab-logo" />
            <span>{sessionTitle}</span>
          </div>
          <button
            type="button"
            className="composer-new-btn"
            title="New session"
            aria-label="New session"
            onClick={startNewSession}
          >
            <Plus size={14} />
          </button>
        </div>
        <button
          type="button"
          className="composer-ctx-trigger"
          title={`Estimated context used: ${formatTokens(ctxStats.used)} / ${formatTokens(ctxStats.budget)} — click to open Context panel`}
          onClick={() => onOpenContext?.()}
        >
          <ContextRing pct={ctxStats.pct} size={15} />
          <span>{formatTokens(ctxStats.used)}</span>
        </button>
      </div>
      {sessions.length > 0 && (
        <div className="composer-sessions-row" aria-label="Composer sessions">
          {sessions.map((s) => (
            <button
              key={s.id}
              className={`composer-session-chip ${s.id === currentSessionId ? 'composer-session-chip-active' : ''}`}
              onClick={() => selectSession(s.id)}
              title={new Date(s.updatedAt).toLocaleString()}
            >
              {s.title}
            </button>
          ))}
          <button className="composer-chip" onClick={exportCurrentSession} disabled={messages.length === 0}>
            Export transcript
          </button>
        </div>
      )}
      <section className="composer-main">
        <div className="composer-scroll">
          <div className="composer-column">
            {empty && (
              <div className="composer-hero">
                <img src="/logo.svg" alt="Gateloom" width={46} height={46} className="composer-hero-logo" />
                <h2>What should GateLoom inspect?</h2>
                <p>Ask in plain language or type / for commands. Every action executes against the deterministic scanner, cross-file graph, and audit verifier.</p>
                <div className="composer-chips">
                  {QUICK_PROMPTS.map((q) => (
                    <button key={q} className="composer-chip" disabled={busy} onClick={() => void send(q)}>
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, i) => (
              <ComposerMessage key={i} msg={m} copied={copiedIdx === i} onCopy={() => void copyMessage(i, m.text)} />
            ))}
            {busy && <div className="composer-msg composer-msg-system">Agents working…</div>}
            <div ref={endRef} />
          </div>
        </div>
        <ComposerDock
          value={input}
          onChange={setInput}
          onSubmit={() => void send()}
          busy={busy}
          modelLabel={slotModelForEffort(settings, effort)}
          providerLabel={PROVIDER_PRESETS.find((p) => p.id === settings.providerPreset)?.label ?? 'Custom'}
          effort={effort}
          models={models}
          discovering={discovering}
          pickerOpen={pickerOpen}
          onTogglePicker={() => setPickerOpen((v) => !v)}
          onClosePicker={() => setPickerOpen(false)}
          onSelectModel={onSelectModel}
          onEffort={setEffort}
          onDiscover={() => void discoverModels()}
          attachments={attachments}
          onAttachments={(atts) => setAttachments((a) => [...a, ...atts])}
          onRemoveAttachment={(name) => setAttachments((a) => a.filter((x) => x.name !== name))}
          contextFiles={files.map((f) => f.path)}
          onInsertText={(text) => setInput((v) => (v.endsWith(text) ? v : v + text))}
        />
      </section>
    </div>
  );
}
