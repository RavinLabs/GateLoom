#!/usr/bin/env node
/**
 * GateLoom MCP server (stdio, JSON-RPC).
 * Implements the Model Context Protocol surface GateLoom needs: initialize,
 * notifications, ping, tools/list, tools/call. Transport is newline-delimited
 * JSON-RPC on stdin/stdout (the stdio transport MCP clients expect);
 * all logging goes to stderr so stdout stays protocol-clean.
 */
import readline from 'node:readline';
import { callTool, MCP_TOOLS } from './tools.js';

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

interface RpcRequest {
  jsonrpc: string;
  id?: number | string;
  method?: string;
  params?: Record<string, unknown>;
}

function send(payload: Record<string, unknown>): void {
  process.stdout.write(JSON.stringify(payload) + '\n');
}

function result(id: number | string, value: unknown): void {
  send({ jsonrpc: '2.0', id, result: value });
}

function error(id: number | string | null, code: number, message: string): void {
  send({ jsonrpc: '2.0', id, error: { code, message } });
}

async function handle(req: RpcRequest): Promise<void> {
  const id = req.id;
  const method = req.method ?? '';

  // Notifications have no id and never get a response.
  if (id === undefined || id === null) return;

  switch (method) {
    case 'initialize': {
      const params = (req.params ?? {}) as { protocolVersion?: string };
      result(id, {
        protocolVersion: params.protocolVersion ?? '2024-11-05',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'gateloom', version: '0.1.0' },
        instructions:
          'GateLoom scans GitHub Actions workflows, Dockerfiles and docker-compose files for security misconfigurations, correlates cross-file risk chains, and returns verified patches. Start with gateloom_list_demos or gateloom_scan_local.',
      });
      return;
    }
    case 'ping':
      result(id, {});
      return;
    case 'tools/list':
      result(id, { tools: MCP_TOOLS });
      return;
    case 'tools/call': {
      const params = (req.params ?? {}) as { name?: string; arguments?: Record<string, unknown> };
      const name = params.name ?? '';
      try {
        const output = await callTool(name, params.arguments ?? {});
        result(id, {
          content: [{ type: 'text', text: JSON.stringify(output, null, 2) }],
          structuredContent: output as JsonValue,
          isError: false,
        });
      } catch (err) {
        result(id, {
          content: [{ type: 'text', text: `Error: ${err instanceof Error ? err.message : String(err)}` }],
          isError: true,
        });
      }
      return;
    }
    default:
      error(id, -32601, `Method not found: ${method}`);
  }
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });
process.stderr.write('GateLoom MCP server ready on stdio\n');

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req: RpcRequest;
  try {
    req = JSON.parse(trimmed) as RpcRequest;
  } catch {
    error(null, -32700, 'Parse error: invalid JSON');
    return;
  }
  void handle(req).catch((err) => {
    process.stderr.write(`MCP handler error: ${err instanceof Error ? err.message : String(err)}\n`);
  });
});
