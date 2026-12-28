import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const serverJs = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../src/mcp/server.js'
);

interface RpcResponse {
  id?: number | string;
  result?: {
    tools?: Array<{ name: string }>;
    content?: Array<{ type: string; text: string }>;
    isError?: boolean;
    serverInfo?: { name: string };
  };
  error?: { message: string };
}

function makeInsecureWorkspace(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-mcp-'));
  fs.writeFileSync(path.join(root, 'Dockerfile'), 'FROM node\nRUN chmod 777 /app\nCMD ["node", "index.js"]\n');
  return root;
}

async function rpcConversation(workspacePath: string, dataDir: string): Promise<RpcResponse[]> {
  const child = spawn(process.execPath, [serverJs], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, GATELOOM_DATA_DIR: dataDir },
  });
  child.stderr.resume();

  const requests = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05' } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'gateloom_scan_local', arguments: { path: workspacePath } } },
  ];

  const responses: RpcResponse[] = [];
  let buffer = '';
  const done = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('MCP conversation timed out')), 30_000);
    child.stdout.on('data', (chunk: Buffer) => {
      buffer += chunk.toString();
      let idx: number;
      while ((idx = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (!line) continue;
        responses.push(JSON.parse(line) as RpcResponse);
        if (responses.length >= 3) {
          clearTimeout(timer);
          child.kill();
          resolve();
        }
      }
    });
    child.on('error', reject);
  });

  for (const req of requests) child.stdin.write(JSON.stringify(req) + '\n');
  await done;
  return responses;
}

test('MCP stdio server: initialize, tools/list, tools/call scan_local end-to-end', async () => {
  const workspace = makeInsecureWorkspace();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-mcp-data-'));
  let responses: RpcResponse[];
  try {
    responses = await rpcConversation(workspace, dataDir);
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
  assert.equal(responses.length, 3);

  const init = responses.find((r) => r.id === 1);
  assert.equal(init?.result?.serverInfo?.name, 'gateloom');

  const list = responses.find((r) => r.id === 2);
  const toolNames = (list?.result?.tools ?? []).map((t) => t.name);
  assert.ok(toolNames.includes('gateloom_scan_local'));
  assert.ok(toolNames.includes('gateloom_scan_repo'));

  const call = responses.find((r) => r.id === 3);
  assert.equal(call?.result?.isError, false);
  const text = call?.result?.content?.[0]?.text ?? '';
  const payload = JSON.parse(text) as { status: string; findings: unknown[]; auditChainValid: boolean };
  assert.equal(payload.status, 'completed');
  assert.ok(payload.findings.length > 0);
  assert.equal(payload.auditChainValid, true);
});
