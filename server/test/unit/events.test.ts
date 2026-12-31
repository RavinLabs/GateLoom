import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { test } from 'node:test';
import type { Response } from 'express';
import { broadcastEvent, liveClientCount, subscribeEvents } from '../../src/core/events.js';

function fakeRes(shouldThrow = false) {
  const emitter = new EventEmitter();
  const headers: Record<string, string> = {};
  const chunks: string[] = [];
  let flushed = false;
  const res = Object.assign(emitter, {
    setHeader: (k: string, v: string) => {
      headers[k] = v;
    },
    flushHeaders: () => {
      flushed = true;
    },
    write: (data: string) => {
      if (shouldThrow) throw new Error('broken pipe');
      chunks.push(data);
      return true;
    },
  });
  return { res: res as unknown as Response, emitter, headers, chunks, wasFlushed: () => flushed };
}

test('events SSE bus: subscribe, broadcast, close cleanup, error cleanup, and dead-client pruning', () => {
  const base = liveClientCount();
  const c1 = fakeRes();
  const c2 = fakeRes();

  subscribeEvents(c1.res);
  assert.equal(c1.headers['Content-Type'], 'text/event-stream; charset=utf-8');
  assert.equal(c1.headers['Cache-Control'], 'no-cache, no-transform');
  assert.equal(c1.wasFlushed(), true);
  assert.equal(liveClientCount(), base + 1);
  assert.match(c1.chunks[0] ?? '', /^event: connected\n/);

  subscribeEvents(c2.res);
  assert.equal(liveClientCount(), base + 2);

  broadcastEvent('scan:saved', { id: 'scan-1' });
  assert.match(c1.chunks[1] ?? '', /^event: scan:saved\ndata: \{"id":"scan-1"\}\n\n$/);
  assert.match(c2.chunks[1] ?? '', /^event: scan:saved\ndata: \{"id":"scan-1"\}\n\n$/);

  // Close removes c1
  c1.emitter.emit('close');
  assert.equal(liveClientCount(), base + 1);

  // Error removes c2
  c2.emitter.emit('error', new Error('reset'));
  assert.equal(liveClientCount(), base);

  // Broadcast when no new clients are listening is a safe no-op
  broadcastEvent('scans:cleared', { count: 0 });

  // Client that throws on write is pruned cleanly
  const throwing = fakeRes(false);
  subscribeEvents(throwing.res);
  assert.equal(liveClientCount(), base + 1);
  (throwing.res as unknown as { write: (s: string) => void }).write = () => {
    throw new Error('EPIPE');
  };
  broadcastEvent('workspace:changed', { path: '/tmp' });
  assert.equal(liveClientCount(), base);
});
