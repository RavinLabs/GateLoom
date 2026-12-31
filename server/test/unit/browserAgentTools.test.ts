import assert from 'node:assert/strict';
import test from 'node:test';
import type { Response } from 'express';
import { AGENT_TOOL_SCHEMAS, execAgentTool } from '../../src/composer/agentTools.js';
import { resolveProviderConfig } from '../../src/config.js';
import { subscribeEvents } from '../../src/core/events.js';
import { RunStore } from '../../src/core/store.js';

test('AGENT_TOOL_SCHEMAS exposes all 7 GateLoom Secure Browser tools', () => {
  const names = new Set(AGENT_TOOL_SCHEMAS.map((t) => t.function.name));
  assert.ok(names.has('gateloom_browser_status'));
  assert.ok(names.has('gateloom_browser_scan_url'));
  assert.ok(names.has('gateloom_browser_open'));
  assert.ok(names.has('gateloom_browser_screenshot'));
  assert.ok(names.has('gateloom_browser_inspect_dom'));
  assert.ok(names.has('gateloom_browser_extract_text'));
  assert.ok(names.has('gateloom_browser_interact'));
});

test('browser agent tools enforce SSRF guard and broadcast tenant-scoped browser:open SSE', async () => {
  const deps = {
    store: new RunStore(),
    providerConfig: resolveProviderConfig(),
    tenantId: 'tenant-br-1',
  };

  const statusRes = await execAgentTool('gateloom_browser_status', {}, deps);
  assert.equal((statusRes.output as { level1: boolean }).level1, true);

  await assert.rejects(
    () => execAgentTool('gateloom_browser_scan_url', { url: 'http://127.0.0.1:8787' }, deps),
    /SSRF protection/i,
  );
  await assert.rejects(
    () => execAgentTool('gateloom_browser_open', { url: 'file:///etc/passwd' }, deps),
    /Only http:\/\/ and https:\/\/ URLs are allowed/i,
  );
  await assert.rejects(
    () => execAgentTool('gateloom_browser_inspect_dom', { url: 'http://169.254.169.254' }, deps),
    /SSRF protection/i,
  );
  await assert.rejects(
    () => execAgentTool('gateloom_browser_extract_text', { url: 'http://localhost:8787' }, deps),
    /SSRF protection/i,
  );
  await assert.rejects(
    () => execAgentTool('gateloom_browser_screenshot', { url: 'https://example.com' }, deps),
    /Level 2 Playwright browser mode is disabled/i,
  );
  await assert.rejects(
    () => execAgentTool('gateloom_browser_interact', { url: 'https://example.com', steps: [{ action: 'wait', ms: 100 }] }, deps),
    /Level 2 Playwright browser mode is disabled/i,
  );

  const makeMockRes = () => {
    const writes: string[] = [];
    const handlers: Record<string, () => void> = {};
    const res = {
      setHeader() {},
      flushHeaders() {},
      write(chunk: string) {
        writes.push(chunk);
        return true;
      },
      on(ev: string, fn: () => void) {
        handlers[ev] = fn;
      },
    } as unknown as Response;
    return { res, writes, close: () => handlers.close?.() };
  };

  const mine = makeMockRes();
  const other = makeMockRes();
  subscribeEvents(mine.res, 'tenant-br-1');
  subscribeEvents(other.res, 'tenant-br-2');
  try {
    const openRes = await execAgentTool('gateloom_browser_open', { url: 'gateloom.averqel.com', mode: 'live' }, deps);
    assert.equal((openRes.output as { mode: string }).mode, 'live');
    assert.ok(mine.writes.some((w) => w.includes('event: browser:open') && w.includes('gateloom.averqel.com')));
    assert.equal(other.writes.some((w) => w.includes('browser:open')), false);
  } finally {
    mine.close();
    other.close();
  }
});
