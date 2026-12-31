import { useRef, useState } from 'react';
import type { Attachment } from '../components/composer/ComposerDock.tsx';
import type { QueuedPrompt } from '../components/composer/ComposerQueueBar.tsx';

export interface UseComposerQueueDeps {
  busyMap: Record<string, boolean>;
  abortMapRef: React.MutableRefObject<Map<string, AbortController>>;
  onDispatch: (text: string, sid: string, attachments: Attachment[]) => void;
  appendLog: (line: string, cls?: string) => void;
}

/**
 * Isolated per-session Steer & Queue state machine for ComposerPanel.
 * Each open tab maintains its own queue and pending steer slot so parallel
 * sessions never interfere even when using the same LLM model.
 */
export function useComposerQueue({ busyMap, abortMapRef, onDispatch, appendLog }: UseComposerQueueDeps) {
  const [queueMap, setQueueMap] = useState<Record<string, QueuedPrompt[]>>({});
  const queueMapRef = useRef<Record<string, QueuedPrompt[]>>({});
  queueMapRef.current = queueMap;
  const steerPendingRef = useRef<Map<string, QueuedPrompt>>(new Map());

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

  function clearQueue(sid: string) {
    setQueueMap((prev) => ({ ...prev, [sid]: [] }));
  }

  function dropSessionQueue(sid: string) {
    steerPendingRef.current.delete(sid);
    setQueueMap((prev) => {
      if (!prev[sid]) return prev;
      const next = { ...prev };
      delete next[sid];
      return next;
    });
  }

  function undoQueued(sid: string, id: string): QueuedPrompt | null {
    const item = (queueMapRef.current[sid] ?? []).find((q) => q.id === id);
    if (!item) return null;
    removeQueued(sid, id);
    appendLog(`$ pulled queued message back to input [${sid.slice(0, 8)}]`, 'cmd');
    return item;
  }

  function steerItem(sid: string, item: QueuedPrompt, label = 'steering') {
    if (busyMap[sid]) {
      steerPendingRef.current.set(sid, item);
      appendLog(`$ ${label} [${sid.slice(0, 8)}] → interrupting current turn`, 'cmd');
      abortMapRef.current.get(sid)?.abort();
    } else {
      onDispatch(item.text, sid, item.attachments);
    }
  }

  function steerQueued(sid: string, id: string) {
    const item = (queueMapRef.current[sid] ?? []).find((q) => q.id === id);
    if (!item) return;
    removeQueued(sid, id);
    steerItem(sid, item, 'steering');
  }

  function steerRaw(sid: string, text: string, attachments: Attachment[]) {
    if (!text && attachments.length === 0) return;
    const item: QueuedPrompt = {
      id: `q-steer-${Date.now()}`,
      text,
      attachments: [...attachments],
      createdAt: Date.now(),
    };
    steerItem(sid, item, 'steering immediately');
  }

  function drainNext(sid: string, canAutoDrain: boolean) {
    const steered = steerPendingRef.current.get(sid);
    if (steered) {
      steerPendingRef.current.delete(sid);
      window.setTimeout(() => onDispatch(steered.text, sid, steered.attachments), 0);
      return;
    }
    if (!canAutoDrain) return;
    const nextList = queueMapRef.current[sid] ?? [];
    if (nextList.length === 0) return;
    const [head, ...rest] = nextList;
    setQueueMap((prev) => ({ ...prev, [sid]: rest }));
    appendLog(`$ auto-running queued [${sid.slice(0, 8)}]: ${head.text || `${head.attachments.length} attachment(s)`}`, 'cmd');
    window.setTimeout(() => onDispatch(head.text, sid, head.attachments), 0);
  }

  return {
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
  };
}
