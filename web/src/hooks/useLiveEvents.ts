import { useEffect, useState } from 'react';
import type { ScanListItem } from '../api/api.ts';

export type LiveStatus = 'connecting' | 'connected' | 'reconnecting';

export interface LlmMetadataEvent {
  kind: 'runtime-learned' | 'catalog-synced';
  baseUrl?: string;
  model?: string;
  contextWindowTokens?: number;
  contextWindowSource?: 'runtime-learned';
  providerCount?: number;
  modelCount?: number;
  fetchedAt?: number;
  ts?: number;
}

interface LiveHandlers {
  enabled?: boolean;
  onScanSaved?: (item: ScanListItem) => void;
  onScanDeleted?: (id: string) => void;
  onScansCleared?: () => void;
  onWorkspaceChanged?: () => void;
  onComposerSessionsChanged?: (payload: { action?: string; id?: string; title?: string }) => void;
  onLlmMetadata?: (payload: LlmMetadataEvent) => void;
}

/**
 * Subscribes to GateLoom's real-time Server-Sent Events stream (`/api/events`).
 * Automatically reconnects on drop — zero manual refresh or polling required.
 */
export function useLiveEvents(handlers: LiveHandlers): LiveStatus {
  const enabled = handlers.enabled !== false;
  const [status, setStatus] = useState<LiveStatus>('connecting');

  useEffect(() => {
    if (!enabled) {
      setStatus('connecting');
      return;
    }
    const token = (() => {
      try {
        return typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('gateloom-session-token') : null;
      } catch {
        return null;
      }
    })();
    const es = new EventSource(token ? `/api/events?token=${encodeURIComponent(token)}` : '/api/events');

    es.addEventListener('connected', () => setStatus('connected'));
    es.addEventListener('heartbeat', () => setStatus('connected'));

    es.addEventListener('scan:saved', (ev) => {
      try {
        const item = JSON.parse((ev as MessageEvent).data) as ScanListItem;
        if (item && typeof item === 'object' && 'id' in item) {
          if (item.summary && typeof item.summary.totalFindings === 'number') {
            handlers.onScanSaved?.(item);
          } else {
            handlers.onWorkspaceChanged?.();
          }
        }
      } catch {
        // ignore malformed event
      }
    });

    es.addEventListener('scan:deleted', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as { id?: string };
        if (data.id) handlers.onScanDeleted?.(data.id);
      } catch {
        // ignore
      }
    });

    es.addEventListener('scans:cleared', () => {
      handlers.onScansCleared?.();
    });

    es.addEventListener('workspace:changed', () => {
      handlers.onWorkspaceChanged?.();
    });

    es.addEventListener('composer:sessions:changed', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as { action?: string; id?: string; title?: string };
        handlers.onComposerSessionsChanged?.(data ?? {});
      } catch {
        // ignore malformed event
      }
    });

    es.addEventListener('llm:metadata', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as LlmMetadataEvent;
        if (data && typeof data === 'object' && data.kind) {
          handlers.onLlmMetadata?.(data);
        }
      } catch {
        // ignore malformed event
      }
    });

    es.onerror = () => {
      setStatus('reconnecting');
    };

    return () => {
      es.close();
    };
    // Handlers are wired via closures that only rely on stable React state setters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  return status;
}
