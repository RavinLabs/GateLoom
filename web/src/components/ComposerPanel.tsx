import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, PanelLeft, PanelLeftClose, Plus, X } from 'lucide-react';
import {
  discoverLlmModels,
  fetchWorkspaceGitRemote,
  respondComposerPermission,
  streamComposer,
  type ScanListItem,
  type ScanRun,
} from '../api.ts';
import type { AgentUsage, ComposerPart, ComposerToolCallRecord, PendingPermission, PermissionDecision } from '../apiTypes.ts';
import { computeContextStats, formatTokens } from '../contextStats.ts';
import { buildLlmOverride, loadCachedModels, PROVIDER_PRESETS, saveCachedModels, type Effort, type GateLoomSettings } from '../settings.ts';
import { slotModelForEffort } from '../modelCatalog.ts';
import { ComposerDock, type Attachment } from './ComposerDock.tsx';
import { ComposerMessage, type ComposerMsg } from './ComposerMessage.tsx';
import { ContextRing } from './ContextPanel.tsx';
import { ComposerWelcome } from './ComposerWelcome.tsx';
export type ComposerWorkspaceKind = 'none' | 'github' | 'mine' | 'local';
import { loadSessions, newSessionId, saveSessions, titleFor, transcriptMarkdown, type ComposerSession } from '../composerSessions.ts';
import {
  deleteRemoteSession,
  fetchRemoteSession,
  fetchRemoteSessions,
  renameRemoteSession,
  saveRemoteSession,
} from '../composerSessionsApi.ts';
import { ComposerSessionHistory } from './ComposerSessionHistory.tsx';
import { ComposerQueueBar, type QueuedPrompt } from './ComposerQueueBar.tsx';
import { SessionStatusGrid, type SessionRunStatus } from './SessionStatusGrid.tsx';
import './sessionStatusGrid.css';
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
  onLiveUsage?: (usage: AgentUsage | null) => void;
  sessionSyncTick?: number;
}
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
  onLiveUsage,
  sessionSyncTick = 0,
}: ComposerPanelProps) {
  const [sessions, setSessions] = useState<ComposerSession[]>(() => loadSessions());
  const [currentSessionId, setCurrentSessionId] = useState<string>(() => sessions[0]?.id ?? newSessionId());
  const [openTabIds, setOpenTabIds] = useState<string[]>(() => [sessions[0]?.id ?? currentSessionId]);
  const [busyMap, setBusyMap] = useState<Record<string, boolean>>({});
  const [statusMap, setStatusMap] = useState<Record<string, SessionRunStatus>>({});
  const [queueMap, setQueueMap] = useState<Record<string, QueuedPrompt[]>>({});
  const queueMapRef = useRef<Record<string, QueuedPrompt[]>>({});
  queueMapRef.current = queueMap;
  const steerPendingRef = useRef<Map<string, QueuedPrompt>>(new Map());
  const busy = Boolean(busyMap[currentSessionId]);
  const currentQueue = queueMap[currentSessionId] ?? [];
  const messages = useMemo(
    () => sessions.find((s) => s.id === currentSessionId)?.messages ?? [],
    [sessions, currentSessionId],
  );
  const sessionsRef = useRef<ComposerSession[]>(sessions);
  sessionsRef.current = sessions;
  const setSessionBusy = (sid: string, val: boolean) => {
    setBusyMap((prev) => {
      if (val) return { ...prev, [sid]: true };
      const next = { ...prev };
      delete next[sid];
      return next;
    });
    if (val) {
      setStatusMap((prev) => ({ ...prev, [sid]: 'running' }));
    }
  };
  const updateSessionMessages = (sid: string, updater: (prev: ComposerMsg[]) => ComposerMsg[]) => {
    setSessions((prev) => {
      const existing = prev.find((s) => s.id === sid);
      const nextMsgs = updater(existing?.messages ?? []);
      const updated: ComposerSession = {
        id: sid,
        title: existing && existing.title && existing.title !== 'New session' ? existing.title : titleFor(nextMsgs),
        createdAt: existing?.createdAt ?? Date.now(),
        updatedAt: Date.now(),
        messages: nextMsgs,
      };
      const next = [updated, ...prev.filter((s) => s.id !== sid)].slice(0, 50);
      saveSessions(next);
      return next;
    });
  };
  const setMessages = (updater: ComposerMsg[] | ((prev: ComposerMsg[]) => ComposerMsg[])) => {
    updateSessionMessages(currentSessionId, (prev) => (typeof updater === 'function' ? updater(prev) : updater));
  };
  const [historyOpen, setHistoryOpen] = useState(false);
  const [sessionIdCopied, setSessionIdCopied] = useState(false);
  const syncTimerRef = useRef<number | null>(null);
  const [input, setInput] = useState('');
  const [wsKind, setWsKind] = useState<ComposerWorkspaceKind>(initialWorkspace && initialWorkspace !== 'paste' ? initialWorkspace : 'github');
  const [wsValue, setWsValue] = useState('');
  const [workMode, setWorkMode] = useState<'github' | 'local'>('github');
  const [linkedGitRepo, setLinkedGitRepo] = useState<{
    slug: string;
    branch: string | null;
    dirty?: boolean;
    accountMatches?: boolean | null;
    ghLogin?: string | null;
  } | null>(null);
  useEffect(() => {
    if (wsKind !== 'local' || !wsValue.trim()) {
      setLinkedGitRepo(null);
      return;
    }
    let cancelled = false;
    void fetchWorkspaceGitRemote(wsValue.trim())
      .then((info) => {
        if (!cancelled && info.githubSlug) {
          setLinkedGitRepo({
            slug: info.githubSlug,
            branch: info.branch,
            dirty: info.dirty,
            accountMatches: info.accountMatches,
            ghLogin: info.ghLogin,
          });
          const stateTag = info.dirty ? 'dirty' : 'clean';
          const warn = info.accountMatches === false ? ` [warn: gh @${info.ghLogin}]` : '';
          appendLog(`$ linked git remote: ${info.githubSlug}${info.branch ? ` (${info.branch}, ${stateTag})` : ''}${warn}`, info.accountMatches === false ? 'err' : 'ok');
        } else if (!cancelled) {
          setLinkedGitRepo(null);
        }
      })
      .catch(() => {
        if (!cancelled) setLinkedGitRepo(null);
      });
    return () => {
      cancelled = true;
    };
  }, [wsKind, wsValue]);
  const [log, setLog] = useState<string[]>(['$ gateloom composer ready', '$ native gh + server tools linked']);
  const [effort, setEffort] = useState<Effort>('medium');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [models, setModels] = useState<string[]>(() =>
    [...new Set([settings.model, settings.fastModel, settings.strongModel, ...loadCachedModels(settings.baseUrl)].filter(Boolean))]
  );
  useEffect(() => {
    setModels((prev) =>
      [...new Set([settings.model, settings.fastModel, settings.strongModel, ...loadCachedModels(settings.baseUrl), ...prev].filter(Boolean))]
    );
  }, [settings.baseUrl, settings.model, settings.fastModel, settings.strongModel]);
  const [discovering, setDiscovering] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const abortMapRef = useRef<Map<string, AbortController>>(new Map());
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busy]);
  // Hydrate session metadata from SQLite on mount and on live SSE composer:sessions:changed events.
  useEffect(() => {
    void fetchRemoteSessions()
      .then((remote) => {
        setSessions((prev) => {
          const remoteIds = new Set(remote.map((r) => r.id));
          const byId = new Map(prev.map((s) => [s.id, s]));
          for (const r of remote) {
            const existing = byId.get(r.id);
            if (!existing) {
              byId.set(r.id, { id: r.id, title: r.title, createdAt: r.createdAt, updatedAt: r.updatedAt, messages: [] });
            } else if (r.updatedAt > existing.updatedAt) {
              byId.set(r.id, { ...existing, title: r.title, updatedAt: r.updatedAt });
            }
          }
          // When triggered by a live SSE sync after mount, prune sessions removed remotely if they aren't active.
          if (sessionSyncTick > 0) {
            for (const [id, s] of byId.entries()) {
              if (!remoteIds.has(id) && s.messages.length > 0 && id !== currentSessionId && !busyMap[id]) {
                byId.delete(id);
              }
            }
          }
          return Array.from(byId.values()).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 50);
        });
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionSyncTick]);
  useEffect(() => {
    if (messages.length === 0 || busy) return;
    const existing = sessions.find((s) => s.id === currentSessionId);
    if (!existing) return;
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      void saveRemoteSession(existing).catch(() => {});
    }, 400);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, currentSessionId, busy]);
  function startNewSession() {
    const id = newSessionId();
    setOpenTabIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setCurrentSessionId(id);
    appendLog('$ new composer session started', 'cmd');
  }
  function closeTab(id: string) {
    abortMapRef.current.get(id)?.abort();
    abortMapRef.current.delete(id);
    steerPendingRef.current.delete(id);
    setQueueMap((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setSessionBusy(id, false);
    setOpenTabIds((prev) => {
      const next = prev.filter((t) => t !== id);
      if (next.length === 0) {
        const fresh = newSessionId();
        setCurrentSessionId(fresh);
        return [fresh];
      }
      if (id === currentSessionId) {
        const fallback = next[next.length - 1];
        void selectSession(fallback);
      }
      return next;
    });
  }
  async function selectSession(id: string) {
    setOpenTabIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    const local = sessionsRef.current.find((s) => s.id === id) ?? loadSessions().find((s) => s.id === id);
    if (local && local.messages.length > 0) {
      setCurrentSessionId(id);
      appendLog(`$ resumed session: ${local.title}`, 'cmd');
      return;
    }
    const remote = await fetchRemoteSession(id).catch(() => null);
    if (!remote) {
      setCurrentSessionId(id);
      return;
    }
    setSessions((prev) => {
      const next = [remote, ...prev.filter((s) => s.id !== id)].slice(0, 50);
      saveSessions(next);
      return next;
    });
    setCurrentSessionId(id);
    appendLog(`$ resumed session: ${remote.title}`, 'cmd');
  }
  function handleRenameSession(id: string, title: string) {
    setSessions((prev) => {
      const next = prev.map((s) => (s.id === id ? { ...s, title, updatedAt: Date.now() } : s));
      saveSessions(next);
      return next;
    });
    void renameRemoteSession(id, title).catch(() => {});
  }
  function handleDeleteSession(id: string) {
    // Abort active stream, drop pending steer, clear queue/status, and remove tab cleanly.
    abortMapRef.current.get(id)?.abort();
    abortMapRef.current.delete(id);
    steerPendingRef.current.delete(id);
    setSessionBusy(id, false);
    setQueueMap((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setStatusMap((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      saveSessions(next);
      return next;
    });
    setOpenTabIds((prev) => {
      const next = prev.filter((t) => t !== id);
      if (next.length === 0) {
        const fresh = newSessionId();
        setCurrentSessionId(fresh);
        return [fresh];
      }
      if (id === currentSessionId) {
        const fallback = next[next.length - 1];
        setCurrentSessionId(fallback);
      }
      return next;
    });
    void deleteRemoteSession(id).catch(() => {});
    appendLog(`$ deleted session ${id.slice(0, 10)}`, 'ok');
  }
  function copySessionId() {
    navigator.clipboard?.writeText(currentSessionId).catch(() => {});
    setSessionIdCopied(true);
    window.setTimeout(() => setSessionIdCopied(false), 1500);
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
      saveCachedModels(settings.baseUrl, list);
      setModels([...new Set([settings.model, ...list].filter(Boolean))]);
      appendLog(`discovered ${list.length} model(s)`, 'ok');
    } catch (e) {
      appendLog(`discover failed: ${e instanceof Error ? e.message : 'error'}`, 'err');
    } finally {
      setDiscovering(false);
    }
  }
  function applyRun(sid: string, run: ScanRun, intent: string, started: number, toolCalls?: ComposerMsg['toolCalls']) {
    const secs = ((performance.now() - started) / 1000).toFixed(1);
    const meta = `${intent} · ${run.agents.length} agents · ${secs}s`;
    updateSessionMessages(sid, (m) => [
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
  function enqueuePrompt(sid: string, text: string, atts: Attachment[]) {
    const item: QueuedPrompt = {
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text,
      attachments: atts,
      createdAt: Date.now(),
    };
    setQueueMap((prev) => {
      const next = [...(prev[sid] ?? []), item];
      appendLog(`$ queued #${next.length} [${sid.slice(0, 8)}]: ${text || `${atts.length} attachment(s)`}`, 'cmd');
      return { ...prev, [sid]: next };
    });
  }
  function reorderQueue(sid: string, fromIndex: number, toIndex: number) {
    setQueueMap((prev) => {
      const list = [...(prev[sid] ?? [])];
      if (fromIndex < 0 || fromIndex >= list.length || toIndex < 0 || toIndex >= list.length) return prev;
      const [moved] = list.splice(fromIndex, 1);
      list.splice(toIndex, 0, moved);
      return { ...prev, [sid]: list };
    });
  }
  function removeQueued(sid: string, id: string) {
    setQueueMap((prev) => ({ ...prev, [sid]: (prev[sid] ?? []).filter((q) => q.id !== id) }));
  }
  function editQueued(sid: string, id: string, text: string) {
    setQueueMap((prev) => ({ ...prev, [sid]: (prev[sid] ?? []).map((q) => (q.id === id ? { ...q, text } : q)) }));
  }
  function undoQueued(sid: string, id: string) {
    const item = (queueMapRef.current[sid] ?? []).find((q) => q.id === id);
    if (!item) return;
    removeQueued(sid, id);
    setInput(item.text);
    if (item.attachments.length > 0) setAttachments((prev) => [...prev, ...item.attachments]);
    appendLog(`$ pulled queued message back to input [${sid.slice(0, 8)}]`, 'cmd');
  }
  function steerQueued(sid: string, id: string) {
    const item = (queueMapRef.current[sid] ?? []).find((q) => q.id === id);
    if (!item) return;
    removeQueued(sid, id);
    if (busyMap[sid]) {
      steerPendingRef.current.set(sid, item);
      appendLog(`$ steering [${sid.slice(0, 8)}] → interrupting current turn`, 'cmd');
      abortMapRef.current.get(sid)?.abort();
    } else {
      void send(item.text, sid, item.attachments);
    }
  }
  function steerNowFromInput() {
    const sid = currentSessionId;
    const text = input.trim();
    if (!text && attachments.length === 0) return;
    const item: QueuedPrompt = {
      id: `q-steer-${Date.now()}`,
      text,
      attachments: [...attachments],
      createdAt: Date.now(),
    };
    setInput('');
    setAttachments([]);
    if (busyMap[sid]) {
      steerPendingRef.current.set(sid, item);
      appendLog(`$ steering immediately [${sid.slice(0, 8)}]`, 'cmd');
      abortMapRef.current.get(sid)?.abort();
    } else {
      void send(item.text, sid, item.attachments);
    }
  }
  function drainNext(sid: string, canAutoDrain: boolean) {
    const steered = steerPendingRef.current.get(sid);
    if (steered) {
      steerPendingRef.current.delete(sid);
      window.setTimeout(() => void send(steered.text, sid, steered.attachments), 0);
      return;
    }
    if (!canAutoDrain) return;
    const nextList = queueMapRef.current[sid] ?? [];
    if (nextList.length === 0) return;
    const [head, ...rest] = nextList;
    setQueueMap((prev) => ({ ...prev, [sid]: rest }));
    appendLog(`$ auto-running queued [${sid.slice(0, 8)}]: ${head.text || `${head.attachments.length} attachment(s)`}`, 'cmd');
    window.setTimeout(() => void send(head.text, sid, head.attachments), 0);
  }
  async function send(raw?: string, targetSid?: string, explicitAttachments?: Attachment[]) {
    const sid = targetSid ?? currentSessionId;
    const setTargetMessages = (updater: (prev: ComposerMsg[]) => ComposerMsg[]) => updateSessionMessages(sid, updater);
    const text = (raw ?? input).trim();
    const activeAttachments = explicitAttachments ?? (targetSid ? [] : attachments);
    if (!text && activeAttachments.length === 0) return;
    // Queue automatically when this session is already running (only from user submit, not auto-drain/steer).
    if (!targetSid && busyMap[sid]) {
      enqueuePrompt(sid, text, activeAttachments);
      setInput('');
      setAttachments([]);
      return;
    }
    if (busyMap[sid]) return;
    if (!targetSid) setInput('');
    const started = performance.now();
    // Attached config files: scan them directly through the composer pipeline path.
    const textFiles = activeAttachments.filter((a) => !a.isImage && a.content.trim().length > 0);
    if (activeAttachments.length > 0) {
      const names = activeAttachments.map((a) => a.name).join(', ');
      setTargetMessages((m) => [...m, { role: 'user', text: text || `Scan attached files: ${names}` }]);
      appendLog(`$ composer: attached ${names}`, 'cmd');
      if (!targetSid) setAttachments([]);
      if (textFiles.length === 0) {
        setTargetMessages((m) => [...m, { role: 'assistant', text: 'Images are attached for context only — GateLoom scans config text files (Dockerfile, compose YAML, workflows). Attach those to run a scan.' }]);
        drainNext(sid, true);
        return;
      }
      setSessionBusy(sid, true);
      let scanOk = true;
      try {
        const run = await onScanFiles(textFiles.map((a) => ({ path: a.name, content: a.content })), sid);
        applyRun(sid, run, 'scan_files', started);
      } catch (e) {
        scanOk = false;
        appendLog(`error: ${e instanceof Error ? e.message : 'scan failed'}`, 'err');
      } finally {
        setSessionBusy(sid, false);
        onRefreshHistory();
        drainNext(sid, scanOk);
      }
      return;
    }
    if (!text) return;
    const priorMsgs = sessionsRef.current.find((s) => s.id === sid)?.messages ?? [];
    setTargetMessages((m) => [...m, { role: 'user', text }]);
    appendLog(`$ composer [${sid.slice(0, 8)}]: ${text}`, 'cmd');
    let effective = text.replace(/^!/, '');
    const hasTarget = /https:\/\/github\.com\/|(?:[A-Za-z]:\\)|(?:\/[\w.\-]+)+/.test(effective);
    const target = workspaceTarget();
    if (!hasTarget && target && /\b(scan|check|run|analyze|inspect)\b/i.test(effective)) {
      effective = `${effective} ${target}`;
      appendLog(`$ workspace context applied: ${target}`);
    }
    const workspaceContext = {
      mode: workMode,
      ...(workMode === 'local' && wsKind === 'local' && wsValue.trim() ? { localPath: wsValue.trim() } : {}),
      ...(linkedGitRepo?.slug
        ? { linkedRepo: linkedGitRepo.slug, branch: linkedGitRepo.branch ?? undefined, dirty: linkedGitRepo.dirty }
        : workMode === 'github' && target?.includes('github.com/')
          ? { linkedRepo: target.replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/$/, '') }
          : {}),
    };
    const appendTextPart = (parts: ComposerPart[] | undefined, type: 'reasoning' | 'text', delta: string): ComposerPart[] => {
      const next = [...(parts ?? [])];
      const last = next[next.length - 1];
      if (last && last.type === type) {
        next[next.length - 1] = { type, text: last.text + delta };
      } else {
        next.push({ type, text: delta });
      }
      return next;
    };
    const history = priorMsgs
      .filter((m) => m.text && (m.role === 'user' || m.role === 'assistant'))
      .map((m) => ({ role: m.role, content: m.text }));
    const streamId = `${sid}-s${Date.now()}`;
    const controller = new AbortController();
    abortMapRef.current.set(sid, controller);
    setTargetMessages((m) => [
      ...m,
      { id: streamId, sessionId: sid, ts: Date.now(), role: 'assistant', text: '', reasoning: '', toolCalls: [], parts: [], streaming: true },
    ]);
    setSessionBusy(sid, true);
    let finalReply = '';
    let finalIntent = 'agent';
    let finalToolCalls: ComposerToolCallRecord[] = [];
    let finalReasoning = '';
    let finalUsage: AgentUsage | undefined;
    let sawScan = false;
    let finishedNormally = false;
    try {
      const token = sessionStorage.getItem('gateloom-github-token') ?? undefined;
      await streamComposer(
        effective,
        {
          githubToken: token,
          llm: buildLlmOverride(settings, llmKey, effort),
          sessionId: sid,
          history,
          workspaceContext,
          signal: controller.signal,
        },
        ({ event, data }) => {
          if (event === 'compacted' && typeof data.count === 'number') {
            setTargetMessages((prev) => prev.map((m) => (m.id === streamId ? { ...m, compactedCount: data.count as number } : m)));
          } else if (event === 'reasoning' && typeof data.delta === 'string') {
            const delta = data.delta;
            finalReasoning += delta;
            setTargetMessages((prev) =>
              prev.map((m) =>
                m.id === streamId
                  ? { ...m, reasoning: (m.reasoning ?? '') + delta, parts: appendTextPart(m.parts, 'reasoning', delta) }
                  : m
              )
            );
          } else if (event === 'text' && typeof data.delta === 'string') {
            const delta = data.delta;
            finalReply += delta;
            setTargetMessages((prev) =>
              prev.map((m) =>
                m.id === streamId
                  ? { ...m, text: m.text + delta, parts: appendTextPart(m.parts, 'text', delta) }
                  : m
              )
            );
          } else if (event === 'tool_start') {
            const call: ComposerToolCallRecord = {
              id: String(data.id ?? `tc-${Date.now()}`),
              name: String(data.name ?? 'tool'),
              args: (data.args as Record<string, unknown>) ?? {},
              ok: false,
              running: true,
              durationMs: 0,
              summary: '',
            };
            appendLog(`$ tool [${sid.slice(0, 8)}] → ${call.name}`, 'cmd');
            setTargetMessages((prev) =>
              prev.map((m) =>
                m.id === streamId
                  ? {
                      ...m,
                      toolCalls: [...(m.toolCalls ?? []), call],
                      parts: [...(m.parts ?? []), { type: 'tool', call, output: '' }],
                    }
                  : m
              )
            );
          } else if (event === 'tool_output' && typeof data.id === 'string' && typeof data.chunk === 'string') {
            const tid = data.id;
            const chunk = data.chunk;
            setTargetMessages((prev) =>
              prev.map((m) => {
                if (m.id !== streamId) return m;
                const parts = (m.parts ?? []).map((p) =>
                  p.type === 'tool' && p.call.id === tid ? { ...p, output: (p.output ?? '') + chunk } : p
                );
                return { ...m, parts };
              })
            );
          } else if (event === 'permission_request' && typeof data.id === 'string') {
            const perm: PendingPermission = {
              id: data.id,
              tool: String(data.tool ?? 'tool'),
              args: (data.args as Record<string, unknown>) ?? {},
            };
            appendLog(`$ permission requested [${sid.slice(0, 8)}]: ${perm.tool}`, 'cmd');
            setTargetMessages((prev) => prev.map((m) => (m.id === streamId ? { ...m, pendingPermission: perm } : m)));
          } else if (event === 'tool_done' && data.call) {
            const done = data.call as ComposerToolCallRecord;
            appendLog(`$ tool [${sid.slice(0, 8)}] ${done.ok ? '✓' : '✗'} ${done.name} (${done.durationMs}ms)`, done.ok ? 'ok' : 'err');
            setTargetMessages((prev) =>
              prev.map((m) => {
                if (m.id !== streamId) return m;
                const list = m.toolCalls ?? [];
                const idx = done.id ? list.findIndex((c) => c.id === done.id) : -1;
                const nextCalls = idx >= 0 ? list.map((c, i) => (i === idx ? { ...done, running: false } : c)) : [...list, { ...done, running: false }];
                const parts = m.parts ?? [];
                const pIdx = done.id ? parts.findIndex((p) => p.type === 'tool' && p.call.id === done.id) : -1;
                const nextParts =
                  pIdx >= 0
                    ? parts.map((p, i) => (i === pIdx && p.type === 'tool' ? { ...p, call: { ...done, running: false } } : p))
                    : [...parts, { type: 'tool' as const, call: { ...done, running: false } }];
                return { ...m, toolCalls: nextCalls, parts: nextParts };
              })
            );
          } else if (event === 'scan' && data.scan) {
            sawScan = true;
            onRunLoaded(data.scan as ScanRun);
          } else if (event === 'usage' && data.usage) {
            finalUsage = data.usage as AgentUsage;
            onLiveUsage?.(finalUsage);
            setTargetMessages((prev) => prev.map((m) => (m.id === streamId ? { ...m, usage: finalUsage } : m)));
          } else if (event === 'done') {
            if (typeof data.reply === 'string' && data.reply) finalReply = data.reply;
            if (typeof data.reasoning === 'string' && data.reasoning) finalReasoning = data.reasoning;
            if (Array.isArray(data.toolCalls)) finalToolCalls = data.toolCalls as ComposerToolCallRecord[];
            if (data.usage) {
              finalUsage = data.usage as AgentUsage;
              onLiveUsage?.(finalUsage);
            }
            const intentObj = data.intent as { kind?: string } | undefined;
            if (intentObj?.kind) finalIntent = intentObj.kind;
            if (typeof data.downloadUrl === 'string') appendLog(`download: ${data.downloadUrl}`);
          } else if (event === 'error' && typeof data.error === 'string') {
            finalReply = `Error: ${data.error}`;
          }
        }
      );
      const secs = ((performance.now() - started) / 1000).toFixed(1);
      const toolMeta = finalToolCalls.length ? ` · ${finalToolCalls.length} tool call(s)` : '';
      setTargetMessages((prev) =>
        prev.map((m) =>
          m.id === streamId
            ? {
                ...m,
                text: finalReply || m.text || (controller.signal.aborted ? 'Stopped by user.' : ''),
                reasoning: finalReasoning || m.reasoning,
                toolCalls: finalToolCalls.length ? finalToolCalls : m.toolCalls,
                usage: finalUsage ?? m.usage,
                intent: finalIntent,
                meta: `${finalIntent}${toolMeta} · ${secs}s`,
                streaming: false,
              }
            : m
        )
      );
      appendLog(`intent=${finalIntent} [${sid.slice(0, 8)}]${sawScan ? ' (scan loaded)' : ''}`, 'ok');
      const isErr = finalReply.startsWith('Error:');
      finishedNormally = !controller.signal.aborted && !isErr;
      setStatusMap((prev) => ({
        ...prev,
        [sid]: controller.signal.aborted ? 'stopped' : isErr ? 'error' : 'done',
      }));
    } catch (e) {
      const aborted = controller.signal.aborted;
      const msg = aborted ? 'Stopped by user.' : e instanceof Error ? e.message : 'Composer request failed';
      setTargetMessages((prev) =>
        prev.map((m) => (m.id === streamId ? { ...m, text: m.text || msg, streaming: false } : m))
      );
      setStatusMap((prev) => ({ ...prev, [sid]: aborted ? 'stopped' : 'error' }));
      if (!aborted) appendLog(`error [${sid.slice(0, 8)}]: ${msg}`, 'err');
    } finally {
      abortMapRef.current.delete(sid);
      setSessionBusy(sid, false);
      const finishedSession = sessionsRef.current.find((s) => s.id === sid);
      if (finishedSession) void saveRemoteSession(finishedSession).catch(() => {});
      onRefreshHistory();
      drainNext(sid, finishedNormally);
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
  const ctxStats = useMemo(
    () => computeContextStats(run, messages.length, messageChars, { model: settings.model }),
    [run, messages.length, messageChars, settings.model],
  );
  useEffect(() => {
    onMessageStats?.(messages.length, messageChars);
  }, [messages.length, messageChars, onMessageStats]);
  const sessionTitle = run ? `${run.sourceRef.replace(/^https:\/\/github\.com\//, '').replace(/^local:/, '')}` : 'New session';
  return (
    <div className="composer-layout">
      <div className="composer-topbar">
        <div className="composer-tab-row" style={{ overflowX: 'auto', minWidth: 0, flexWrap: 'nowrap' }}>
          <button
            type="button"
            className="composer-new-btn"
            title={historyOpen ? 'Hide session history' : 'Show session history'}
            aria-label={historyOpen ? 'Hide session history' : 'Show session history'}
            aria-pressed={historyOpen}
            onClick={() => setHistoryOpen((v) => !v)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 28,
              height: 28,
              borderRadius: 8,
              flexShrink: 0,
              border: `1px solid ${historyOpen ? 'rgba(56,189,248,0.45)' : 'var(--border)'}`,
              background: historyOpen ? 'rgba(56,189,248,0.12)' : 'rgba(255,255,255,0.03)',
              color: historyOpen ? '#e0f2fe' : 'var(--muted)',
              transition: 'background 0.16s ease, border-color 0.16s ease, color 0.16s ease',
            }}
          >
            {historyOpen ? <PanelLeftClose size={14} /> : <PanelLeft size={14} />}
          </button>
          {openTabIds.map((tabId) => {
            const tabSession = sessions.find((s) => s.id === tabId);
            const isActive = tabId === currentSessionId;
            const label = tabSession?.title || (isActive ? sessionTitle : 'New session');
            const tabStatus = busyMap[tabId] ? 'running' : (statusMap[tabId] ?? 'idle');
            const tabBorder =
              tabStatus === 'running'
                ? 'rgba(56,189,248,0.65)'
                : tabStatus === 'error'
                  ? 'rgba(248,113,113,0.55)'
                  : tabStatus === 'stopped'
                    ? 'rgba(251,191,36,0.5)'
                    : tabStatus === 'done'
                      ? 'rgba(74,222,128,0.5)'
                      : isActive
                        ? 'rgba(56,189,248,0.45)'
                        : undefined;
            return (
              <div
                key={tabId}
                className="composer-session-tab"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  cursor: 'pointer',
                  flexShrink: 0,
                  opacity: isActive || tabStatus === 'running' ? 1 : 0.72,
                  borderColor: tabBorder,
                  background: isActive ? undefined : 'transparent',
                }}
                onClick={() => {
                  if (tabId !== currentSessionId) void selectSession(tabId);
                }}
                title={`${label} (${tabId}) · ${tabStatus}`}
              >
                <img src="/logo.svg" alt="" width={14} height={14} className="composer-tab-logo" />
                <SessionStatusGrid status={tabStatus} size={11} />
                <span style={{ maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
                {openTabIds.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Close tab ${label}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      closeTab(tabId);
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: 16,
                      height: 16,
                      padding: 0,
                      border: 'none',
                      borderRadius: 4,
                      background: 'transparent',
                      color: 'var(--muted)',
                      cursor: 'pointer',
                    }}
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
            );
          })}
          <button
            type="button"
            className="composer-new-btn"
            title="New session tab"
            aria-label="New session"
            onClick={startNewSession}
          >
            <Plus size={14} />
          </button>
          <button
            type="button"
            className="composer-new-btn"
            title={`Copy session ID: ${currentSessionId}`}
            aria-label="Copy session ID"
            onClick={copySessionId}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, width: 'auto', padding: '0 7px', borderRadius: 7, fontFamily: 'var(--font-mono)', fontSize: 10 }}
          >
            {sessionIdCopied ? <Check size={11} style={{ color: '#4ade80' }} /> : <Copy size={11} />}
            <span>{sessionIdCopied ? 'Copied' : currentSessionId.slice(0, 10)}</span>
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
      {sessions.length > 0 && !historyOpen && (
        <div className="composer-sessions-row" aria-label="Composer sessions">
          {sessions.slice(0, 8).map((s) => (
            <button
              key={s.id}
              className={`composer-session-chip ${s.id === currentSessionId ? 'composer-session-chip-active' : ''}`}
              onClick={() => void selectSession(s.id)}
              title={`${s.id} · ${new Date(s.updatedAt).toLocaleString()}`}
            >
              {s.title}
            </button>
          ))}
          <button className="composer-chip" onClick={exportCurrentSession} disabled={messages.length === 0}>
            Export transcript
          </button>
        </div>
      )}
      <div style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        <div
          aria-hidden={!historyOpen}
          style={{
            width: historyOpen ? 276 : 0,
            opacity: historyOpen ? 1 : 0,
            flexShrink: 0,
            overflow: 'hidden',
            minHeight: 0,
            padding: historyOpen ? '10px 0 10px 10px' : 0,
            transform: historyOpen ? 'translateX(0)' : 'translateX(-10px)',
            transition:
              'width 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease, transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), padding 0.24s cubic-bezier(0.22, 1, 0.36, 1)',
            pointerEvents: historyOpen ? 'auto' : 'none',
          }}
        >
          <ComposerSessionHistory
            sessions={sessions.map((s) => ({
              id: s.id,
              title: s.title,
              createdAt: s.createdAt,
              updatedAt: s.updatedAt,
              messageCount: s.messages.length,
            }))}
            currentSessionId={currentSessionId}
            statusMap={statusMap}
            history={history}
            onSelect={(id) => void selectSession(id)}
            onNew={startNewSession}
            onRename={handleRenameSession}
            onDelete={handleDeleteSession}
            onClose={() => setHistoryOpen(false)}
          />
        </div>
        <section className="composer-main" style={{ flex: 1, minWidth: 0 }}>
        <div className="composer-scroll">
          <div className="composer-column">
            {empty && (
              <ComposerWelcome busy={busy} onSend={(q) => void send(q)} />
            )}
            {messages.map((m, i) => (
              <ComposerMessage
                key={i}
                msg={m}
                copied={copiedIdx === i}
                onCopy={() => void copyMessage(i, m.text)}
                onPermission={(permId, decision: PermissionDecision) => {
                  setMessages((prev) =>
                    prev.map((msg) => (msg.pendingPermission?.id === permId ? { ...msg, pendingPermission: null } : msg))
                  );
                  appendLog(`$ permission ${decision}: ${permId}`, decision === 'deny' ? 'err' : 'ok');
                  void respondComposerPermission(permId, decision).catch(() => {});
                }}
              />
            ))}
            {busy && <div className="composer-msg composer-msg-system">Agents working…</div>}
            <div ref={endRef} />
          </div>
        </div>
        <ComposerQueueBar
          items={currentQueue}
          busy={busy}
          onReorder={(from, to) => reorderQueue(currentSessionId, from, to)}
          onSteer={(id) => steerQueued(currentSessionId, id)}
          onUndo={(id) => undoQueued(currentSessionId, id)}
          onEdit={(id, text) => editQueued(currentSessionId, id, text)}
          onRemove={(id) => removeQueued(currentSessionId, id)}
          onClear={() => setQueueMap((prev) => ({ ...prev, [currentSessionId]: [] }))}
        />
        <ComposerDock
          value={input}
          onChange={setInput}
          onSubmit={() => void send()}
          onSteerSubmit={steerNowFromInput}
          onStop={() => abortMapRef.current.get(currentSessionId)?.abort()}
          busy={busy}
          workMode={workMode}
          onWorkModeChange={(m) => {
            setWorkMode(m);
            setWsKind(m === 'local' ? 'local' : 'github');
          }}
          linkedRepo={
            linkedGitRepo
              ? `${linkedGitRepo.slug}${linkedGitRepo.branch ? ` (${linkedGitRepo.branch}${linkedGitRepo.dirty ? ' · dirty' : ' · clean'})` : ''}${linkedGitRepo.accountMatches === false ? ` · gh @${linkedGitRepo.ghLogin}` : ''}`
              : null
          }
          modelLabel={slotModelForEffort(settings, effort)}
          providerLabel={PROVIDER_PRESETS.find((p) => p.id === settings.providerPreset)?.label ?? 'Custom'}
          effort={effort}
          models={models}
          discovering={discovering}
          pickerOpen={pickerOpen}
          onTogglePicker={() => {
            setPickerOpen((v) => {
              const next = !v;
              if (next) {
                const cached = loadCachedModels(settings.baseUrl);
                if (cached.length > 0) {
                  setModels((prev) => [...new Set([settings.model, settings.fastModel, settings.strongModel, ...cached, ...prev].filter(Boolean))]);
                } else if (!discovering && settings.baseUrl.trim() && llmKey.trim()) {
                  void discoverModels();
                }
              }
              return next;
            });
          }}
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
    </div>
  );
}
