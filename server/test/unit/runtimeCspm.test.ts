import assert from 'node:assert/strict';
import test from 'node:test';
import { matchesExposedSignature, runRuntimeSurfaceProbe } from '../../src/scanner/posture/runtimeCspm.js';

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

test('matchesExposedSignature validates real artifact bodies and rejects HTML/custom 200 pages', () => {
  assert.equal(matchesExposedSignature('/metrics', 'text/html; charset=utf-8', '<html>Metrics page</html>'), false);
  assert.equal(matchesExposedSignature('/metrics', 'text/plain', 'not a prometheus scrape'), false);
  assert.equal(matchesExposedSignature('/metrics', 'text/plain', '# HELP http_requests_total Count\nhttp_requests_total 42\n'), true);
  assert.equal(matchesExposedSignature('/.env', 'text/plain', 'DB_PASSWORD=secret\n'), true);
  assert.equal(matchesExposedSignature('/.env', 'text/plain', 'plain text error'), false);
  assert.equal(matchesExposedSignature('/.git/HEAD', 'text/plain', 'ref: refs/heads/main\n'), true);
  assert.equal(matchesExposedSignature('/actuator/env', 'application/json', '{"propertySources":[]}'), true);
  assert.equal(matchesExposedSignature('/debug/vars', 'application/json', '{"cmdline":["app"]}'), true);
  assert.equal(matchesExposedSignature('/swagger.json', 'application/json', '{"openapi":"3.1.0"}'), true);
});
