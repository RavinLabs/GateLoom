import fs from 'node:fs';
import path from 'node:path';
import { broadcastEvent } from './events.js';
import type { ScanRun } from './types.js';
const DATA_DIR = path.resolve(process.env.GATELOOM_DATA_DIR || path.join(process.cwd(), 'data'));
const RUNS_FILE = path.join(DATA_DIR, 'runs.json');
const MAX_STORED_RUNS = 30;
export class RunStore {
  private runs: ScanRun[] = [];
  constructor() {
    this.load();
  }
  private load() {
    try {
      if (fs.existsSync(RUNS_FILE)) {
        const raw = fs.readFileSync(RUNS_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) this.runs = parsed;
      }
    } catch {
      this.runs = [];
    }
  }
  private persist() {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
      fs.writeFileSync(RUNS_FILE, JSON.stringify(this.runs.slice(0, MAX_STORED_RUNS), null, 2), { encoding: 'utf8', mode: 0o600 });
    } catch {
      // Non-fatal in read-only hosted environments
    }
  }
  save(run: ScanRun) {
    this.runs.unshift(run);
    if (this.runs.length > MAX_STORED_RUNS) {
      this.runs = this.runs.slice(0, MAX_STORED_RUNS);
    }
    this.persist();
    broadcastEvent('scan:saved', {
      id: run.id,
      sessionId: run.sessionId,
      conversationId: run.conversationId,
      sourceType: run.sourceType,
      sourceRef: run.sourceRef,
      llmMode: run.llmMode,
      createdAt: run.createdAt,
      summary: run.summary,
    });
  }
  list() {
    return this.runs.map((r) => ({
      id: r.id,
      sessionId: r.sessionId,
      conversationId: r.conversationId,
      sourceType: r.sourceType,
      sourceRef: r.sourceRef,
      llmMode: r.llmMode,
      createdAt: r.createdAt,
      summary: r.summary,
    }));
  }
  get(id: string): ScanRun | undefined {
    return this.runs.find((r) => r.id === id);
  }
  remove(id: string): boolean {
    const before = this.runs.length;
    this.runs = this.runs.filter((r) => r.id !== id);
    if (this.runs.length !== before) {
      this.persist();
      broadcastEvent('scan:deleted', { id });
      return true;
    }
    return false;
  }
  clear(): number {
    const removed = this.runs.length;
    this.runs = [];
    this.persist();
    broadcastEvent('scans:cleared', { removed });
    return removed;
  }
}
