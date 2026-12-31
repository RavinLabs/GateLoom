import type { ScanRun, ScannedFileInput } from '../../types.js';
import { loadCliAuth } from '../auth/auth.js';
export interface ScanListItem {
  id: string;
  sourceType: string;
  sourceRef: string;
  llmMode: string;
  createdAt: string;
  summary: ScanRun['summary'];
}
export class CliClientError extends Error {
  readonly code = 'CLI_SERVER';
  constructor(message: string) {
    super(message);
    this.name = 'CliClientError';
  }
}
function authHeaders(): Record<string, string> {
  const tok = process.env.GATELOOM_TOKEN?.trim() || loadCliAuth()?.token;
  return tok ? { Authorization: `Bearer ${tok}` } : {};
}
async function request(base: string, pathName: string, init?: RequestInit): Promise<Response> {
  try {
    const headers = { ...authHeaders(), ...(init?.headers as Record<string, string> | undefined) };
    return await fetch(new URL(pathName, base.replace(/\/$/, '') + '/'), {
      ...init,
      headers,
      signal: AbortSignal.timeout(30_000),
    });
  } catch (err) {
    throw new CliClientError(
      `Cannot reach GateLoom server at ${base}. Start it with \`gateloom serve\` or drop --server to run locally. (${err instanceof Error ? err.message : String(err)})`
    );
  }
}
export async function fetchHealth(base: string): Promise<Record<string, unknown>> {
  const res = await request(base, '/api/health');
  if (!res.ok) throw new CliClientError(`Server health check failed: HTTP ${res.status}`);
  return (await res.json()) as Record<string, unknown>;
}
export async function remoteScan(base: string, payload: unknown): Promise<ScanRun> {
  const res = await request(base, '/api/scans', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as ScanRun & { error?: string };
  if (!res.ok) throw new CliClientError(data.error ?? `Scan failed: HTTP ${res.status}`);
  return data;
}
export async function remoteHistory(base: string): Promise<ScanListItem[]> {
  const res = await request(base, '/api/scans');
  if (!res.ok) throw new CliClientError(`History request failed: HTTP ${res.status}`);
  return (await res.json()) as ScanListItem[];
}
export async function remoteScanById(base: string, id: string): Promise<ScanRun> {
  const res = await request(base, `/api/scans/${encodeURIComponent(id)}`);
  const data = (await res.json().catch(() => ({}))) as ScanRun & { error?: string };
  if (!res.ok) throw new CliClientError(data.error ?? `HTTP ${res.status}`);
  return data;
}
export async function remoteDownload(base: string, id: string, kind: 'diff' | 'audit'): Promise<string> {
  const res = await request(base, `/api/scans/${encodeURIComponent(id)}/${kind}`);
  if (!res.ok) throw new CliClientError(`Download failed: HTTP ${res.status}`);
  return res.text();
}
export type { ScannedFileInput };
