import type { Response } from 'express';

export type LiveEventName =
  | 'connected'
  | 'heartbeat'
  | 'scan:saved'
  | 'scan:deleted'
  | 'scans:cleared'
  | 'workspace:changed'
  | 'pr_gate:completed'
  | 'browser:open'
  | 'composer:sessions:changed'
  | 'llm:metadata';

const clients = new Map<Response, string>();
let heartbeatTimer: NodeJS.Timeout | null = null;

function ensureHeartbeat() {
  if (heartbeatTimer) return;
  heartbeatTimer = setInterval(() => {
    if (clients.size === 0) return;
    const payload = `event: heartbeat\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`;
    for (const res of clients.keys()) {
      try {
        res.write(payload);
      } catch {
        clients.delete(res);
      }
    }
  }, 25_000);
  heartbeatTimer.unref?.();
}

export function subscribeEvents(res: Response, tenantId = '*'): void {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  clients.set(res, tenantId);
  ensureHeartbeat();

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, clients: clients.size, ts: Date.now() })}\n\n`);

  const cleanup = () => {
    clients.delete(res);
  };
  res.on('close', cleanup);
  res.on('error', cleanup);
}

/**
 * Broadcasts an SSE event strictly to subscribers matching `tenantId`.
 * When `tenantId` is omitted or `'*'`, delivers to all subscribers (e.g. global webhook notice).
 */
export function broadcastEvent(event: LiveEventName, data: unknown, tenantId?: string): void {
  if (clients.size === 0) return;
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const [res, subTenant] of clients.entries()) {
    if (tenantId && tenantId !== '*' && subTenant !== '*' && subTenant !== tenantId) {
      continue;
    }
    try {
      res.write(payload);
    } catch {
      clients.delete(res);
    }
  }
}

export function liveClientCount(): number {
  return clients.size;
}
