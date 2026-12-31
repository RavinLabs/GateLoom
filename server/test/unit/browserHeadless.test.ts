import assert from 'node:assert/strict';
import test from 'node:test';
import { crawlPublicSite, fetchCleanWebPage, parseDuckDuckGoHtml, searchPublicWeb } from '../../src/browser/browserActions.js';
import { AGENT_TOOL_SCHEMAS } from '../../src/composer/agentTools.js';

test('parseDuckDuckGoHtml extracts titles, unwraps uddg redirect URLs, and cleans snippets', () => {
  const html = `
    <div class="result">
      <a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fgithub.com%2Ftrending&amp;rut=abc">Trending on <b>GitHub</b></a>
      <a class="result__snippet">See what the GitHub community is &amp; most excited about today.</a>
    </div>
    <div class="result">
      <a class="result__a" href="https://example.com/docs">Example Docs</a>
      <a class="result__snippet">Clean documentation page.</a>
    </div>
  `;
  const results = parseDuckDuckGoHtml(html, 5);
  assert.equal(results.length, 2);
  assert.equal(results[0].url, 'https://github.com/trending');
  assert.equal(results[0].title, 'Trending on GitHub');
  assert.equal(results[0].snippet, 'See what the GitHub community is & most excited about today.');
  assert.equal(results[1].url, 'https://example.com/docs');
});

test('headless web tools block SSRF private and loopback URLs', async () => {
  await assert.rejects(() => fetchCleanWebPage('http://127.0.0.1:3000/secret'), /SSRF/i);
  await assert.rejects(() => fetchCleanWebPage('http://169.254.169.254/latest/meta-data/'), /SSRF/i);
  await assert.rejects(() => crawlPublicSite('http://localhost:8080/'), /SSRF/i);
  await assert.rejects(() => searchPublicWeb('   '), /required/i);
});

test('browser interact schema omits screenshot base64 option and new headless tools are registered', () => {
  const interact = AGENT_TOOL_SCHEMAS.find((t) => t.function.name === 'gateloom_browser_interact');
  assert.ok(interact);
  const props = (interact.function.parameters as { properties: Record<string, unknown> }).properties;
  assert.equal('screenshot' in props, false);

  for (const name of ['gateloom_web_search', 'gateloom_web_fetch', 'gateloom_web_crawl']) {
    assert.ok(
      AGENT_TOOL_SCHEMAS.some((t) => t.function.name === name),
      `Expected tool schema ${name} to be registered`,
    );
  }
});
