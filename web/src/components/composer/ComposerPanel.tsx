import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  discoverLlmModels,
  fetchWorkspaceGitRemote,
  respondComposerPermission,
  respondComposerQuestion,
  streamComposer,
  type ScanListItem,
  type ScanRun,
} from '../../api/api.ts';
import type {
  AgentUsage,
  ApprovalMode,
  ComposerFileChange,
  ComposerPart,
  ComposerStepItem,
  ComposerToolCallRecord,
  PendingPermission,
  PendingQuestion,
  PermissionDecision,
  ComposerContextSnapshot,
  ComposerContextState,
  DiscoveredModel,
  UserQuestionAnswer,
} from '../../api/apiTypes.ts';
import { formatTokens, inferModelContextBudget } from '../../lib/contextStats.ts';
import { buildLlmOverride, loadCachedModelMetadata, loadCachedModels, PROVIDER_PRESETS, resolveContextWindow, saveCachedModels, type Effort, type GateLoomSettings } from '../../lib/settings.ts';
import { slotModelForEffort } from '../../lib/modelCatalog.ts';
import { ComposerDock, type Attachment } from './ComposerDock.tsx';
import { ComposerMessage, type ComposerMsg } from './ComposerMessage.tsx';
import { ContextRing } from './ContextPanel.tsx';
import { ComposerWelcome } from './ComposerWelcome.tsx';
export type ComposerWorkspaceKind = 'none' | 'github' | 'mine' | 'local';
import { loadSessions, newSessionId, saveSessions, titleFor, transcriptMarkdown, type ComposerSession } from '../../lib/composerSessions.ts';
import {
  deleteRemoteSession,
  fetchRemoteSession,
  fetchRemoteSessions,
  renameRemoteSession,
  saveRemoteSession,
} from '../../api/composerSessionsApi.ts';
import { ComposerTabBar } from './ComposerTabBar.tsx';
import { ComposerSessionHistory } from './ComposerSessionHistory.tsx';
import { ComposerQueueBar } from './ComposerQueueBar.tsx';
import { useComposerQueue } from '../../hooks/useComposerQueue.ts';
import { SessionStatusGrid, type SessionRunStatus } from './SessionStatusGrid.tsx';
import './sessionStatusGrid.css';
import './composer.css';
interface ComposerPanelProps {
  initialWorkspace?: 'github' | 'mine' | 'local' | 'paste';
  run: ScanRun | null;
  history: ScanListItem[];
  settings: GateLoomSettings;
  llmKey: string;
  serverModel?: string;
  serverContextWindowTokens?: number;
  serverContextWindowSource?: 'server-configured' | 'not-reported';
  onSelectModel: (model: string) => void;
  onRunLoaded: (run: ScanRun) => void;
  onOpenScan: (id: string) => void;
  onRefreshHistory: () => void;
  onScanFiles: (files: Array<{ path: string; content: string }>, sessionId?: string) => Promise<ScanRun>;
  onOpenContext?: () => void;
  onContextUpdate?: (context: ComposerContextState) => void;
  onTraceMessages?: (messages: ComposerMsg[]) => void;
  sessionSyncTick?: number;
}
export function ComposerPanel({ initialWorkspace,
  run,
  history,
  settings,
  llmKey,
  serverModel,
  serverContextWindowTokens,
  serverContextWindowSource,
  onSelectModel,
  onRunLoaded,
  onOpenScan,
  onRefreshHistory,
  onScanFiles,
  onOpenContext,
  onContextUpdate,
  onTraceMessages,
  sessionSyncTick = 0,
}: ComposerPanelProps) {
  const [sessions, setSessions] = useState<ComposerSession[]>(() => loadSessions());
  const [currentSessionId, setCurrentSessionId] = useState<string>(() => sessions[0]?.id ?? newSessionId());
  const [openTabIds, setOpenTabIds] = useState<string[]>(() => [sessions[0]?.id ?? currentSessionId]);
  const [busyMap, setBusyMap] = useState<Record<string, boolean>>({});
  const [statusMap, setStatusMap] = useState<Record<string, SessionRunStatus>>({});
  const [contextSnapshotsBySession, setContextSnapshotsBySession] = useState<Record<string, ComposerContextSnapshot[]>>({});
  const [compactionBySession, setCompactionBySession] = useState<Record<string, ComposerContextState['compaction']>>({});
  const busy = Boolean(busyMap[currentSessionId]);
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
  const [approvalMode, setApprovalMode] = useState<ApprovalMode>(() => {
    try {
      const saved = localStorage.getItem('gateloom-approval-mode');
      return saved === 'ask' || saved === 'auto' || saved === 'full' ? saved : 'auto';
    } catch {
      return 'auto';
    }
  });
  const handleApprovalModeChange = (next: ApprovalMode) => {
    setApprovalMode(next);
    try {
      localStorage.setItem('gateloom-approval-mode', next);
    } catch {
      // ignore storage errors
    }
    appendLog(`$ approval mode → ${next}`, 'cmd');
  };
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
  const [modelMetadata, setModelMetadata] = useState<Record<string, DiscoveredModel>>(() => loadCachedModelMetadata(settings.baseUrl));
  useEffect(() => {
    setModelMetadata(loadCachedModelMetadata(settings.baseUrl));
    setModels((prev) =>
      [...new Set([settings.model, settings.fastModel, settings.strongModel, ...loadCachedModels(settings.baseUrl), ...prev].filter(Boolean))]
    );
  }, [settings.baseUrl, settings.model, settings.fastModel, settings.strongModel]);
  const [discovering, setDiscovering] = useState(false);
  const lastModelDiscoveryAtRef = useRef(0);
  const modelDiscoveryGenerationRef = useRef(0);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const abortMapRef = useRef<Map<string, AbortController>>(new Map());
  const blockedRemoteIdsRef = useRef<Set<string>>(new Set());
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
    if (!existing || blockedRemoteIdsRef.current.has(existing.id)) return;
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      if (blockedRemoteIdsRef.current.has(existing.id)) return;
      void saveRemoteSession(existing)
        .then((status) => {
          if (status === 400 || status === 409) {
            blockedRemoteIdsRef.current.add(existing.id);
            // Persist removal to localStorage so stale foreign-tenant IDs never re-fire on reload.
            setSessions((prev) => {
              const next = prev.filter((s) => s.id !== existing.id);
              saveSessions(next);
              return next;
            });
            setOpenTabIds((prev) => {
              const next = prev.filter((t) => t !== existing.id);
              if (existing.id === currentSessionId) {
                const fallback = next[next.length - 1] ?? newSessionId();
                setCurrentSessionId(fallback);
                return next.length > 0 ? next : [fallback];
              }
              return next.length > 0 ? next : [newSessionId()];
            });
          }
        })
        .catch(() => {});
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
    dropSessionQueue(id);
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
    dropSessionQueue(id);
    setSessionBusy(id, false);
    setStatusMap((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setContextSnapshotsBySession((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setCompactionBySession((prev) => {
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
  function recordContextSnapshot(sid: string, snapshot: ComposerContextSnapshot) {
    if (snapshot.sessionId && snapshot.sessionId !== sid) return;
    setContextSnapshotsBySession((prev) => {
      const current = prev[sid] ?? [];
      const index = current.findIndex((item) => item.requestId === snapshot.requestId);
      const next = index < 0
        ? [...current, snapshot]
        : current.map((item, i) => (i === index ? snapshot : item));
      return { ...prev, [sid]: next.slice(-42) };
    });
  }
  function recordCompaction(
    sid: string,
    status: NonNullable<ComposerContextState['compaction']>['status'],
    reason: NonNullable<ComposerContextState['compaction']>['reason'],
    beforeTokens?: number,
    afterTokens?: number,
    error?: string,
  ) {
    setCompactionBySession((prev) => ({
      ...prev,
      [sid]: { status, reason, beforeTokens, afterTokens, error },
    }));
  }
  function workspaceTarget(): string | null {
    if (wsKind === 'github' && wsValue.trim()) return wsValue.trim();
    if (wsKind === 'mine' && wsValue) return `https://github.com/${wsValue}`;
    if (wsKind === 'local' && wsValue.trim()) return wsValue.trim();
    return null;
  }
  const discoverModels = useCallback(async () => {
    const generation = ++modelDiscoveryGenerationRef.current;
    lastModelDiscoveryAtRef.current = Date.now();
    setDiscovering(true);
    try {
      const list = await discoverLlmModels(settings.baseUrl, llmKey);
      if (generation !== modelDiscoveryGenerationRef.current) return;
      saveCachedModels(settings.baseUrl, list);
      setModelMetadata(Object.fromEntries(list.map((model) => [model.id, model])));
      setModels((previous) => [...new Set([...previous, ...list.map((model) => model.id)].filter(Boolean))]);
      appendLog(`discovered ${list.length} model(s)`, 'ok');
    } catch (e) {
      if (generation === modelDiscoveryGenerationRef.current) appendLog(`discover failed: ${e instanceof Error ? e.message : 'error'}`, 'err');
    } finally {
      if (generation === modelDiscoveryGenerationRef.current) setDiscovering(false);
    }
  }, [settings.baseUrl, llmKey]);
  useEffect(() => {
    if (settings.baseUrl.trim() && (llmKey.trim() || (serverModel && !serverModel.startsWith('none ')))) void discoverModels();
  }, [settings.baseUrl, llmKey, serverModel, discoverModels]);
  useEffect(() => {
    if (
      pickerOpen &&
      !discovering &&
      settings.baseUrl.trim() &&
      (llmKey.trim() || (serverModel && !serverModel.startsWith('none '))) &&
      Date.now() - lastModelDiscoveryAtRef.current > 60_000
    ) {
      void discoverModels();
    }
  }, [pickerOpen, discovering, settings.baseUrl, llmKey, serverModel, discoverModels]);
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
  const sendRef = useRef<(raw?: string, targetSid?: string, explicitAttachments?: Attachment[]) => Promise<void>>(async () => {});
  const {
    queueMap,
    enqueuePrompt,
    reorderQueue,
    removeQueued,
    editQueued,
    clearQueue,
    dropSessionQueue,
    undoQueued,
    steerQueued,
    steerRaw,
    drainNext,
  } = useComposerQueue({
    busyMap,
    abortMapRef,
    onDispatch: (text, sid, atts) => void sendRef.current(text, sid, atts),
    appendLog,
  });
  const currentQueue = queueMap[currentSessionId] ?? [];
  function steerNowFromInput() {
    const text = input.trim();
    if (!text && attachments.length === 0) return;
    const atts = [...attachments];
    setInput('');
    setAttachments([]);
    steerRaw(currentSessionId, text, atts);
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
    setCompactionBySession((prev) => {
      const next = { ...prev };
      delete next[sid];
      return next;
    });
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
          llm: buildLlmOverride(settings, llmKey, effort, {
            model: serverModel,
            contextWindowTokens: serverContextWindowTokens,
            source: serverContextWindowSource,
          }, modelMetadata[slotModelForEffort(settings, effort).trim()]),
          sessionId: sid,
          history,
          workspaceContext,
          approvalMode,
          signal: controller.signal,
        },
        ({ event, data }) => {
          if (event === 'context' && data.snapshot && typeof data.snapshot === 'object') {
            recordContextSnapshot(sid, data.snapshot as ComposerContextSnapshot);
          } else if (event === 'compacted' && typeof data.count === 'number') {
            setTargetMessages((prev) => prev.map((m) => (m.id === streamId ? { ...m, compactedCount: data.count as number } : m)));
          } else if (event === 'compaction_started') {
            const reason = (data.reason as 'auto' | 'overflow' | 'manual') || 'auto';
            recordCompaction(sid, 'running', reason, typeof data.beforeTokens === 'number' ? data.beforeTokens : undefined);
            setTargetMessages((prev) =>
              prev.map((m) =>
                m.id === streamId
                  ? { ...m, compaction: { status: 'running', reason, beforeTokens: typeof data.beforeTokens === 'number' ? data.beforeTokens : undefined } }
                  : m,
              ),
            );
          } else if (event === 'compaction_ended') {
            const reason = (data.reason as 'auto' | 'overflow' | 'manual') || 'auto';
            recordCompaction(
              sid,
              'completed',
              reason,
              typeof data.beforeTokens === 'number' ? data.beforeTokens : undefined,
              typeof data.afterTokens === 'number' ? data.afterTokens : undefined,
            );
            setTargetMessages((prev) =>
              prev.map((m) =>
                m.id === streamId
                  ? {
                      ...m,
                      compactedCount: typeof data.count === 'number' ? data.count : m.compactedCount,
                      compaction: {
                        status: 'completed',
                        reason,
                        count: typeof data.count === 'number' ? data.count : undefined,
                        beforeTokens: typeof data.beforeTokens === 'number' ? data.beforeTokens : undefined,
                        afterTokens: typeof data.afterTokens === 'number' ? data.afterTokens : undefined,
                        summary: typeof data.summary === 'string' ? data.summary : undefined,
                        mode: data.mode === 'llm' ? 'llm' : 'deterministic',
                      },
                    }
                  : m,
              ),
            );
          } else if (event === 'compaction_failed') {
            const reason = (data.reason as 'auto' | 'overflow' | 'manual') || 'auto';
            recordCompaction(sid, 'failed', reason, undefined, undefined, typeof data.error === 'string' ? data.error : 'Compaction failed');
            setTargetMessages((prev) =>
              prev.map((m) =>
                m.id === streamId
                  ? { ...m, compaction: { status: 'failed', reason, error: typeof data.error === 'string' ? data.error : 'Compaction failed' } }
                  : m,
              ),
            );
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
          } else if (event === 'question_request' && typeof data.id === 'string') {
            const q: PendingQuestion = {
              id: data.id,
              question: String(data.question ?? 'Choose an option:'),
              options: Array.isArray(data.options) ? data.options.map((x) => String(x)) : [],
              multiSelect: Boolean(data.multiSelect),
              recommended: typeof data.recommended === 'string' ? data.recommended : undefined,
            };
            appendLog(`$ question requested [${sid.slice(0, 8)}]: ${q.question.slice(0, 36)}`, 'cmd');
            setTargetMessages((prev) => prev.map((m) => (m.id === streamId ? { ...m, pendingQuestion: q } : m)));
          } else if (event === 'steps' && Array.isArray(data.steps)) {
            const steps = data.steps as ComposerStepItem[];
            setTargetMessages((prev) => prev.map((m) => (m.id === streamId ? { ...m, steps } : m)));
          } else if (event === 'agent_start' && typeof data.agentId === 'string') {
            const aid = data.agentId;
            const paid = typeof data.parentAgentId === 'string' ? data.parentAgentId : undefined;
            setTargetMessages((prev) =>
              prev.map((m) => (m.id === streamId ? { ...m, agentId: aid, ...(paid ? { parentAgentId: paid } : {}) } : m))
            );
          } else if (event === 'subagent_start' && typeof data.subagentId === 'string') {
            const subagentId = data.subagentId;
            const parentAgentId = typeof data.parentAgentId === 'string' ? data.parentAgentId : undefined;
            const role = String(data.role ?? 'Subagent');
            const task = String(data.task ?? '');
            appendLog(`$ subagent [${sid.slice(0, 8)}] spawned: ${role}`, 'cmd');
            setTargetMessages((prev) =>
              prev.map((m) => {
                if (m.id !== streamId) return m;
                const parts = m.parts ?? [];
                if (parts.some((p) => p.type === 'subagent' && p.subagent.subagentId === subagentId)) return m;
                return {
                  ...m,
                  parts: [
                    ...parts,
                    {
                      type: 'subagent' as const,
                      subagent: { subagentId, ...(parentAgentId ? { parentAgentId } : {}), role, task, status: 'running', reasoning: '', toolCalls: [], parts: [] },
                    },
                  ],
                };
              })
            );
          } else if (event === 'subagent_reasoning' && typeof data.subagentId === 'string' && typeof data.delta === 'string') {
            const subagentId = data.subagentId;
            const delta = data.delta;
            setTargetMessages((prev) =>
              prev.map((m) => {
                if (m.id !== streamId) return m;
                return {
                  ...m,
                  parts: (m.parts ?? []).map((p) =>
                    p.type === 'subagent' && p.subagent.subagentId === subagentId
                      ? {
                          ...p,
                          subagent: {
                            ...p.subagent,
                            reasoning: p.subagent.reasoning + delta,
                            parts: appendTextPart(p.subagent.parts, 'reasoning', delta),
                          },
                        }
                      : p
                  ),
                };
              })
            );
          } else if (event === 'subagent_tool_start' && typeof data.subagentId === 'string') {
            const subagentId = data.subagentId;
            const tid = String(data.id ?? `${subagentId}-${Date.now()}`);
            const call: ComposerToolCallRecord = {
              id: tid,
              name: String(data.name ?? 'tool'),
              args: (data.args as Record<string, unknown>) ?? {},
              ok: true,
              durationMs: 0,
              summary: '',
              running: true,
            };
            setTargetMessages((prev) =>
              prev.map((m) => {
                if (m.id !== streamId) return m;
                return {
                  ...m,
                  parts: (m.parts ?? []).map((p) =>
                    p.type === 'subagent' && p.subagent.subagentId === subagentId
                      ? {
                          ...p,
                          subagent: {
                            ...p.subagent,
                            toolCalls: [...p.subagent.toolCalls, { call }],
                            parts: [...(p.subagent.parts ?? []), { type: 'tool', call, output: '' }],
                          },
                        }
                      : p
                  ),
                };
              })
            );
          } else if (event === 'subagent_tool_output' && typeof data.subagentId === 'string' && typeof data.chunk === 'string') {
            const subagentId = data.subagentId;
            const tid = String(data.id ?? '');
            const chunk = data.chunk;
            setTargetMessages((prev) =>
              prev.map((m) => {
                if (m.id !== streamId) return m;
                return {
                  ...m,
                  parts: (m.parts ?? []).map((p) =>
                    p.type === 'subagent' && p.subagent.subagentId === subagentId
                      ? {
                          ...p,
                          subagent: {
                            ...p.subagent,
                            toolCalls: p.subagent.toolCalls.map((t) =>
                              t.call.id === tid ? { ...t, output: (t.output ?? '') + chunk } : t
                            ),
                            parts: (p.subagent.parts ?? []).map((sp) =>
                              sp.type === 'tool' && sp.call.id === tid ? { ...sp, output: (sp.output ?? '') + chunk } : sp
                            ),
                          },
                        }
                      : p
                  ),
                };
              })
            );
          } else if (event === 'subagent_tool_done' && typeof data.subagentId === 'string' && data.call) {
            const subagentId = data.subagentId;
            const done = data.call as ComposerToolCallRecord;
            setTargetMessages((prev) =>
              prev.map((m) => {
                if (m.id !== streamId) return m;
                const nextChanges = done.fileChange
                  ? [...(m.fileChanges ?? []).filter((fc) => fc.filePath !== done.fileChange!.filePath), done.fileChange]
                  : m.fileChanges;
                return {
                  ...m,
                  fileChanges: nextChanges,
                  parts: (m.parts ?? []).map((p) => {
                    if (p.type !== 'subagent' || p.subagent.subagentId !== subagentId) return p;
                    const idx = done.id ? p.subagent.toolCalls.findIndex((t) => t.call.id === done.id) : -1;
                    const nextCalls =
                      idx >= 0
                        ? p.subagent.toolCalls.map((t, i) => (i === idx ? { ...t, call: { ...done, running: false } } : t))
                        : [...p.subagent.toolCalls, { call: { ...done, running: false } }];
                    const spList = p.subagent.parts ?? [];
                    const spIdx = done.id ? spList.findIndex((sp) => sp.type === 'tool' && sp.call.id === done.id) : -1;
                    const nextSubParts =
                      spIdx >= 0
                        ? spList.map((sp, i) => (i === spIdx && sp.type === 'tool' ? { ...sp, call: { ...done, running: false } } : sp))
                        : [...spList, { type: 'tool' as const, call: { ...done, running: false } }];
                    return { ...p, subagent: { ...p.subagent, toolCalls: nextCalls, parts: nextSubParts } };
                  }),
                };
              })
            );
          } else if (event === 'subagent_done' && typeof data.subagentId === 'string') {
            const subagentId = data.subagentId;
            const ok = Boolean(data.ok);
            const durationMs = typeof data.durationMs === 'number' ? data.durationMs : undefined;
            const summary = typeof data.summary === 'string' ? data.summary : undefined;
            const report = typeof data.report === 'string' ? data.report : undefined;
            const subUsage = data.usage as AgentUsage | undefined;
            appendLog(`$ subagent [${sid.slice(0, 8)}] ${ok ? '✓' : '✗'} ${String(data.role ?? 'Subagent')}${summary ? ` (${summary})` : ''}`, ok ? 'ok' : 'err');
            setTargetMessages((prev) =>
              prev.map((m) => {
                if (m.id !== streamId) return m;
                return {
                  ...m,
                  parts: (m.parts ?? []).map((p) =>
                    p.type === 'subagent' && p.subagent.subagentId === subagentId
                      ? {
                          ...p,
                          subagent: {
                            ...p.subagent,
                            status: ok ? 'completed' : 'failed',
                            durationMs,
                            summary,
                            report,
                            usage: subUsage,
                          },
                        }
                      : p
                  ),
                };
              })
            );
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
                const nextChanges = done.fileChange
                  ? [...(m.fileChanges ?? []).filter((fc) => fc.filePath !== done.fileChange!.filePath), done.fileChange]
                  : m.fileChanges;
                return { ...m, toolCalls: nextCalls, parts: nextParts, fileChanges: nextChanges };
              })
            );
          } else if (event === 'scan' && data.scan) {
            sawScan = true;
            onRunLoaded(data.scan as ScanRun);
          } else if (event === 'usage' && data.usage) {
            finalUsage = data.usage as AgentUsage;
            setTargetMessages((prev) => prev.map((m) => (m.id === streamId ? { ...m, usage: finalUsage } : m)));
          } else if (event === 'done') {
            if (typeof data.reply === 'string' && data.reply) finalReply = data.reply;
            if (typeof data.reasoning === 'string' && data.reasoning) finalReasoning = data.reasoning;
            if (Array.isArray(data.toolCalls)) finalToolCalls = data.toolCalls as ComposerToolCallRecord[];
            if (data.usage) {
              finalUsage = data.usage as AgentUsage;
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
      if (finishedSession) {
        void saveRemoteSession(finishedSession)
          .then((status) => {
            if (status === 400) {
              setSessions((prev) => prev.filter((s) => s.id !== finishedSession.id));
              setOpenTabIds((prev) => prev.filter((t) => t !== finishedSession.id));
            }
          })
          .catch(() => {});
      }
      onRefreshHistory();
      drainNext(sid, finishedNormally);
    }
  }
  sendRef.current = send;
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
  const activeModelSlot = slotModelForEffort(settings, effort).trim();
  const activeModel = activeModelSlot || (serverModel && !serverModel.startsWith('none ') ? serverModel : '');
  const windowResolution = resolveContextWindow(settings, activeModel, {
    model: serverModel,
    contextWindowTokens: serverContextWindowTokens,
    source: serverContextWindowSource,
  }, modelMetadata[activeModel]);
  const activeSnapshots = contextSnapshotsBySession[currentSessionId] ?? [];
  const latestContextSnapshot = activeSnapshots.at(-1) ?? null;
  const modelContextWindowTokens =
    latestContextSnapshot?.model === activeModel &&
    (windowResolution.tokens === undefined || latestContextSnapshot.contextWindowTokens === windowResolution.tokens)
      ? latestContextSnapshot.contextWindowTokens
      : windowResolution.tokens ?? (activeModel ? inferModelContextBudget(activeModel) : serverContextWindowTokens ?? 128_000);
  const modelContextWindowSource = windowResolution.tokens
    ? windowResolution.source
    : activeModel
      ? 'model-family estimate'
      : 'fallback';
  const contextState = useMemo<ComposerContextState>(() => ({
    sessionId: currentSessionId,
    model: activeModel,
    messageCount: messages.length,
    messageChars,
    modelContextWindowTokens,
    modelContextWindowSource,
    snapshots: activeSnapshots,
    ...(compactionBySession[currentSessionId] ? { compaction: compactionBySession[currentSessionId] } : {}),
  }), [
    activeModel,
    activeSnapshots,
    compactionBySession,
    currentSessionId,
    messageChars,
    messages.length,
    modelContextWindowSource,
    modelContextWindowTokens,
  ]);
  const topContextTokens = latestContextSnapshot?.providerPromptTokens ?? latestContextSnapshot?.estimatedPromptTokens ?? 0;
  const topContextPct = (topContextTokens / Math.max(1, modelContextWindowTokens)) * 100;
  useEffect(() => {
    onContextUpdate?.(contextState);
    onTraceMessages?.(messages);
  }, [contextState, messages, onContextUpdate, onTraceMessages]);
  const sessionTitle = run ? `${run.sourceRef.replace(/^https:\/\/github\.com\//, '').replace(/^local:/, '')}` : 'New session';
  return (
    <div className="composer-layout">
      <div className="composer-topbar">
        <ComposerTabBar
          historyOpen={historyOpen}
          onToggleHistory={() => setHistoryOpen((v) => !v)}
          openTabIds={openTabIds}
          sessions={sessions}
          currentSessionId={currentSessionId}
          sessionTitle={sessionTitle}
          busyMap={busyMap}
          statusMap={statusMap}
          sessionIdCopied={sessionIdCopied}
          hasMessages={messages.length > 0}
          onSelectSession={(id) => void selectSession(id)}
          onCloseTab={closeTab}
          onNewSession={startNewSession}
          onCopySessionId={copySessionId}
          onExportSession={exportCurrentSession}
        />
        <button
          type="button"
          className="composer-ctx-trigger"
          title={latestContextSnapshot
            ? `${latestContextSnapshot.status === 'measured' ? 'Provider-measured' : 'Estimated'} latest request: ${formatTokens(topContextTokens)} / ${formatTokens(latestContextSnapshot.contextWindowTokens)} tokens for ${latestContextSnapshot.model}`
            : `No model request in this session yet · ${activeModel || 'no active model'} · click to open Context panel`}
          onClick={() => onOpenContext?.()}
        >
          <ContextRing pct={topContextPct} size={15} />
          <span>{latestContextSnapshot ? `${latestContextSnapshot.status === 'measured' ? '' : '~'}${formatTokens(topContextTokens)}` : 'Context'}</span>
        </button>
      </div>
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
                onActionPrompt={(prompt) => void send(prompt)}
                onPermission={(permId, decision: PermissionDecision) => {
                  setMessages((prev) =>
                    prev.map((msg) => (msg.pendingPermission?.id === permId ? { ...msg, pendingPermission: null } : msg))
                  );
                  if (decision === 'full') handleApprovalModeChange('full');
                  appendLog(`$ permission ${decision}: ${permId}`, decision === 'deny' ? 'err' : 'ok');
                  void respondComposerPermission(permId, decision).catch(() => {});
                }}
                onAnswerQuestion={(qId, answer: UserQuestionAnswer) => {
                  setMessages((prev) =>
                    prev.map((msg) => (msg.pendingQuestion?.id === qId ? { ...msg, pendingQuestion: null } : msg))
                  );
                  appendLog(`$ answered question ${qId}`, 'ok');
                  void respondComposerQuestion(qId, answer).catch(() => {});
                }}
              />
            ))}
            <div ref={endRef} />
          </div>
        </div>
        <div
          className={`cm-working-dock ${busy ? 'cm-working-dock-active' : ''}`}
          role="status"
          aria-live="polite"
          aria-label={busy ? 'Agents working' : undefined}
        >
          <div className="cm-working-row">
            <span className="cm-wave" aria-hidden="true">
              <i /><i /><i /><i /><i />
            </span>
            <span className="cm-working-text">Agents working…</span>
          </div>
        </div>
        <ComposerQueueBar
          items={currentQueue}
          busy={busy}
          onReorder={(from, to) => reorderQueue(currentSessionId, from, to)}
          onSteer={(id) => steerQueued(currentSessionId, id)}
          onUndo={(id) => {
            const item = undoQueued(currentSessionId, id);
            if (!item) return;
            setInput(item.text);
            if (item.attachments.length > 0) setAttachments((prev) => [...prev, ...item.attachments]);
          }}
          onEdit={(id, text) => editQueued(currentSessionId, id, text)}
          onRemove={(id) => removeQueued(currentSessionId, id)}
          onClear={() => clearQueue(currentSessionId)}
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
          approvalMode={approvalMode}
          onApprovalModeChange={handleApprovalModeChange}
          linkedRepo={
            linkedGitRepo
              ? `${linkedGitRepo.slug}${linkedGitRepo.branch ? ` (${linkedGitRepo.branch}${linkedGitRepo.dirty ? ' · dirty' : ' · clean'})` : ''}${linkedGitRepo.accountMatches === false ? ` · gh @${linkedGitRepo.ghLogin}` : ''}`
              : null
          }
          modelLabel={slotModelForEffort(settings, effort)}
          providerLabel={PROVIDER_PRESETS.find((p) => p.id === settings.providerPreset)?.label ?? 'Custom'}
          effort={effort}
          models={models}
          modelMetadata={modelMetadata}
          discovering={discovering}
          pickerOpen={pickerOpen}
          onTogglePicker={() => setPickerOpen((open) => !open)}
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
