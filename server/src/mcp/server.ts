#!/usr/bin/env node
/**
 * GateLoom MCP server — stdio transport (newline-delimited JSON-RPC).
 * All logging goes to stderr so stdout stays protocol-clean.
 * The same handler serves Streamable HTTP at POST /mcp (see ../app.ts).
 */
import '../cli/silenceSqliteWarning.js';
import readline from 'node:readline';
import { handleMcpRpc, type RpcRequest } from './protocol.js';
const rl = readline.createInterface({ input: process.stdin, terminal: false });
process.stderr.write('GateLoom MCP server ready on stdio\n');
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req: RpcRequest;
  try {
    req = JSON.parse(trimmed) as RpcRequest;
  } catch {
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: invalid JSON' } }) + '\n');
    return;
  }
  void handleMcpRpc(req)
    .then((res) => {
      if (res) process.stdout.write(JSON.stringify(res) + '\n');
    })
    .catch((err) => {
      process.stderr.write(`MCP handler error: ${err instanceof Error ? err.message : String(err)}\n`);
    });
});
