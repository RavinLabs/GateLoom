import type { Response } from 'express';

export type LiveEventName =
  | 'connected'
  | 'heartbeat'
  | 'scan:saved'
  | 'scan:deleted'
  | 'scans:cleared'
  | 'workspace:changed';

const clients = new Set<Response>();
let heartbeatTimer: NodeJS.Timeout | null = null;

function ensureHeartbeat() {
  if (heartbeatTimer) return;
  heartbeatTimer = setInterval(() => {
    if (clients.size === 0) return;
    const payload = `event: heartbeat\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`;
    for (const res of clients) {
      try {
        res.write(payload);
      } catch {
        clients.delete(res);
      }
    }
  }, 25_000);
  heartbeatTimer.unref?.();
}

export function subscribeEvents(res: Response): void {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  clients.add(res);
  ensureHeartbeat();

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, clients: clients.size, ts: Date.now() })}\n\n`);

  const cleanup = () => {
    clients.delete(res);
  };
  res.on('close', cleanup);
  res.on('error', cleanup);
}

export function broadcastEvent(event: LiveEventName, data: unknown): void {
  if (clients.size === 0) return;
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) {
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
