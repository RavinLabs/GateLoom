import assert from 'node:assert/strict';
import test from 'node:test';
import { runRuntimeSurfaceProbe } from '../../src/scanner/runtimeCspm.js';

test('runRuntimeSurfaceProbe blocks loopback/private targets via SSRF guard', async () => {
  await assert.rejects(() => runRuntimeSurfaceProbe('http://127.0.0.1:8787'), /SSRF/i);
  await assert.rejects(() => runRuntimeSurfaceProbe('http://169.254.169.254/latest/meta-data/'), /SSRF/i);
});

test('runRuntimeSurfaceProbe flags exposed .env and ignores HTML SPA fallback', async () => {
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async (url: string | URL) => {
      const u = String(url);
      if (u.endsWith('/.env')) {
        return new Response('SECRET=nope', { status: 200, headers: { 'content-type': 'text/plain' } });
      }
      if (u.endsWith('/.git/HEAD')) {
        return new Response('<html>SPA</html>', { status: 200, headers: { 'content-type': 'text/html' } });
      }
      if (u === 'https://example.com/' || u === 'https://example.com') {
        return new Response('<html>ok</html>', {
          status: 200,
          headers: {
            'content-type': 'text/html',
            'strict-transport-security': 'max-age=31536000',
            'x-content-type-options': 'nosniff',
            'x-frame-options': 'DENY',
          },
        });
      }
      return new Response('not found', { status: 404 });
    }) as typeof fetch;

    const report = await runRuntimeSurfaceProbe('https://example.com');
    assert.equal(report.https, true);
    const envCheck = report.exposedEndpoints.find((e) => e.path === '/.env')!;
    const gitCheck = report.exposedEndpoints.find((e) => e.path === '/.git/HEAD')!;
    assert.equal(envCheck.exposed, true);
    assert.equal(gitCheck.exposed, false);
    assert.ok(report.findings.some((f) => f.ruleId === 'RT-EXPOSED-ENDPOINT' && f.filePath.endsWith('/.env')));
    assert.match(report.honestScope, /does not deploy kernel ebpf/i);
  } finally {
    globalThis.fetch = origFetch;
  }
});
