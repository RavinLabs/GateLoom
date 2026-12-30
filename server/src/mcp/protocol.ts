import fs from 'node:fs';
import { callTool, MCP_TOOLS } from './tools.js';

function readServerVersion(): string {
  try {
    const pkg = JSON.parse(fs.readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as { version?: string };
    return pkg.version ?? '0.57.2';
  } catch {
    return '0.57.2';
  }
}
const SERVER_VERSION = readServerVersion();
export interface RpcRequest {
  jsonrpc: string;
  id?: number | string;
  method?: string;
  params?: Record<string, unknown>;
}
export interface RpcResponse {
  jsonrpc: '2.0';
  id: number | string | null;
  result?: Record<string, unknown>;
  error?: { code: number; message: string };
}
const INSTRUCTIONS =
  'GateLoom scans GitHub Actions workflows, Dockerfiles and docker-compose files for security misconfigurations, correlates cross-file risk chains, and returns verified patches. Start with gateloom_scan_local or gateloom_scan_repo.';
/**
 * Shared MCP request handler used by both transports:
 * stdio (server.ts) and Streamable HTTP (app.ts POST /mcp).
 * Returns null for notifications (no response should be sent).
 */
export async function handleMcpRpc(req: RpcRequest, tenantId = 'default'): Promise<RpcResponse | null> {
  const id = req.id;
  if (id === undefined || id === null) return null;
  const method = req.method ?? '';
  switch (method) {
    case 'initialize': {
      const params = (req.params ?? {}) as { protocolVersion?: string };
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: params.protocolVersion ?? '2024-11-05',
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'gateloom', version: SERVER_VERSION },
          instructions: INSTRUCTIONS,
        },
      };
    }
    case 'ping':
      return { jsonrpc: '2.0', id, result: {} };
    case 'tools/list':
      return { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } };
    case 'tools/call': {
      const params = (req.params ?? {}) as { name?: string; arguments?: Record<string, unknown> };
      try {
        const output = await callTool(params.name ?? '', params.arguments ?? {}, tenantId);
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(output, null, 2) }],
            structuredContent: output,
            isError: false,
          },
        };
      } catch (err) {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: `Error: ${err instanceof Error ? err.message : String(err)}` }],
            isError: true,
          },
        };
      }
    }
    default:
      return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
  }
}
