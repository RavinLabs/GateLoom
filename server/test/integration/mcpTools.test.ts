import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { callTool, MCP_TOOLS } from '../../src/mcp/tools.js';
import { INSECURE_DOCKERFILE } from '../fixtures/configs.js';

test('MCP tools: catalog contains scan_local/scan_repo and no demo tools', () => {
  const names = MCP_TOOLS.map((t) => t.name);
  assert.ok(names.includes('gateloom_scan_local'));
  assert.ok(names.includes('gateloom_scan_repo'));
  assert.equal(names.some((n) => n.includes('demo')), false);
});

test('MCP tools: scan_local stamps sessionId and get_scan round-trips', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-mcp-tools-'));
  let scanId: string | null = null;
  try {
    fs.writeFileSync(path.join(dir, 'Dockerfile'), INSECURE_DOCKERFILE, 'utf8');
    const summary = (await callTool('gateloom_scan_local', {
      path: dir,
      sessionId: 'sess-mcp-tools',
    })) as { scanId: string; sessionId: string | null; findings: Array<{ ruleId: string }> };
    scanId = summary.scanId;
    assert.equal(summary.sessionId, 'sess-mcp-tools');
    assert.ok(summary.findings.some((f) => f.ruleId === 'DF-001'));

    const fetched = (await callTool('gateloom_get_scan', { scanId: summary.scanId })) as {
      scanId: string;
      sessionId: string | null;
    };
    assert.equal(fetched.scanId, summary.scanId);
    assert.equal(fetched.sessionId, 'sess-mcp-tools');

    const listed = (await callTool('gateloom_list_scans', {})) as Array<{ id: string }>;
    assert.ok(listed.some((s) => s.id === summary.scanId));
  } finally {
    if (scanId) {
      const { RunStore } = await import('../../src/core/store.js');
      new RunStore().remove(scanId);
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
