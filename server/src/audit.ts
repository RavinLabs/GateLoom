import crypto from 'node:crypto';
import type { AuditEvent } from './types.js';

const GENESIS_HASH = '0'.repeat(64);

function computeHash(
  seq: number,
  timestamp: string,
  stage: string,
  actor: string,
  message: string,
  prevHash: string
): string {
  const payload = JSON.stringify({ seq, timestamp, stage, actor, message, prevHash });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export class AuditLog {
  private events: AuditEvent[] = [];

  append(stage: string, actor: string, message: string): AuditEvent {
    const seq = this.events.length + 1;
    const timestamp = new Date().toISOString();
    const prevHash = this.events.length === 0 ? GENESIS_HASH : this.events[this.events.length - 1].hash;
    const hash = computeHash(seq, timestamp, stage, actor, message, prevHash);
    const event: AuditEvent = { seq, timestamp, stage, actor, message, prevHash, hash };
    this.events.push(event);
    return event;
  }

  getEvents(): AuditEvent[] {
    return [...this.events];
  }
}

export function verifyAuditChain(events: AuditEvent[]): boolean {
  let expectedPrev = GENESIS_HASH;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.seq !== i + 1) return false;
    if (ev.prevHash !== expectedPrev) return false;
    const expectedHash = computeHash(ev.seq, ev.timestamp, ev.stage, ev.actor, ev.message, ev.prevHash);
    if (ev.hash !== expectedHash) return false;
    expectedPrev = ev.hash;
  }
  return true;
}
