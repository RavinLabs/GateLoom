/* Safe, SSRF-protected browser inspection, extraction, screenshot, and interaction helpers for Composer LLM agents. */
import { validatePublicHttpUrl } from './browserScanner.js';
import { isLevel2BrowserEnabled } from '../routes/browser.js';

interface PwPageLike {
  on(ev: string, fn: (...args: unknown[]) => void): void;
  goto(url: string, opts: { waitUntil: string; timeout: number }): Promise<unknown>;
  title(): Promise<string>;
  url(): string;
  content(): Promise<string>;
  click(selector: string, opts?: { timeout?: number }): Promise<void>;
  fill(selector: string, value: string, opts?: { timeout?: number }): Promise<void>;
  press(selector: string, key: string, opts?: { timeout?: number }): Promise<void>;
  waitForTimeout(ms: number): Promise<void>;
  screenshot(opts: { type: 'png'; fullPage?: boolean }): Promise<Buffer>;
}

interface PwBrowserLike {
  newContext(opts: { viewport: { width: number; height: number } }): Promise<{
    newPage(): Promise<PwPageLike>;
    close(): Promise<void>;
  }>;
  close(): Promise<void>;
}

async function withPlaywrightPage<T>(
  rawUrl: string,
  fn: (page: PwPageLike, consoleErrors: string[]) => Promise<T>,
): Promise<T> {
  if (!isLevel2BrowserEnabled()) {
    throw new Error('Level 2 Playwright browser mode is disabled. Enable it in Super Admin Console -> System & Controls.');
  }
  const target = validatePublicHttpUrl(rawUrl);
  const modName = 'playwright';
  let pw: { chromium?: { launch(opts: { headless: boolean; timeout: number }): Promise<PwBrowserLike> } };
  try {
    pw = (await import(modName)) as typeof pw;
  } catch {
    throw new Error('Playwright runtime is not installed on this host. Install `playwright` + Chromium to use headless browser actions.');
  }
  if (!pw.chromium) {
    throw new Error('Playwright Chromium launcher unavailable on this host.');
  }
  const browser = await pw.chromium.launch({ headless: true, timeout: 15_000 });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    try {
      const page = await ctx.newPage();
      const consoleErrors: string[] = [];
      page.on('console', (msg: unknown) => {
        const m = msg as { type?: () => string; text?: () => string };
        if (m.type?.() === 'error' && consoleErrors.length < 20) consoleErrors.push(m.text?.() ?? 'console error');
      });
      await page.goto(target.toString(), { waitUntil: 'domcontentloaded', timeout: 15_000 });
      return await fn(page, consoleErrors);
    } finally {
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
}

async function readBoundedText(res: Response, maxBytes = 300_000): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) {
    return (await res.text()).slice(0, maxBytes);
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      const room = maxBytes - total;
      chunks.push(value.byteLength > room ? value.subarray(0, room) : value);
      total += Math.min(value.byteLength, room);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(Buffer.concat(chunks, total));
}

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extractLinks(html: string, baseUrl: string, limit = 30): Array<{ href: string; text: string }> {
  const out: Array<{ href: string; text: string }> = [];
  const seen = new Set<string>();
  for (const m of html.matchAll(/<a[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    if (out.length >= limit) break;
    try {
      const resolved = new URL(m[1], baseUrl);
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') continue;
      const href = resolved.toString();
      if (seen.has(href)) continue;
      seen.add(href);
      out.push({ href, text: stripTags(m[2]).slice(0, 80) });
    } catch {
      continue;
    }
  }
  return out;
}

export async function inspectPublicPageDom(rawUrl: string) {
  const target = validatePublicHttpUrl(rawUrl);
  const res = await fetch(target.toString(), {
    signal: AbortSignal.timeout(10_000),
    headers: { 'User-Agent': 'GateLoom-Browser-Agent/1.0' },
  });
  const finalUrl = res.url || target.toString();
  validatePublicHttpUrl(finalUrl);
  const html = await readBoundedText(res, 300_000);
  const title = stripTags(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
  const metaDesc = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1] ?? '';
  const headings = [...html.matchAll(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/gi)].map((m) => stripTags(m[1])).filter(Boolean).slice(0, 15);
  const links = extractLinks(html, finalUrl, 20);
  const forms = (html.match(/<form\b/gi) ?? []).length;
  const scripts = (html.match(/<script\b/gi) ?? []).length;
  return { url: finalUrl, statusCode: res.status, title, metaDesc, headings, links, formCount: forms, scriptCount: scripts };
}

export async function extractPublicPageText(rawUrl: string, maxChars = 6000) {
  const target = validatePublicHttpUrl(rawUrl);
  const res = await fetch(target.toString(), {
    signal: AbortSignal.timeout(10_000),
    headers: { 'User-Agent': 'GateLoom-Browser-Agent/1.0' },
  });
  const finalUrl = res.url || target.toString();
  validatePublicHttpUrl(finalUrl);
  const html = await readBoundedText(res, 300_000);
  const text = stripTags(html);
  const cap = Math.min(12_000, Math.max(500, Math.floor(maxChars)));
  return {
    url: finalUrl,
    statusCode: res.status,
    length: text.length,
    truncated: text.length > cap,
    text: text.slice(0, cap),
  };
}

export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
}

export function parseDuckDuckGoHtml(html: string, maxResults = 8): WebSearchResult[] {
  const results: WebSearchResult[] = [];
  const blockRe = /<a[^>]+class="[^"]*result__a[^"]*"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>(?:[\s\S]*?<a[^>]+class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>)?/gi;
  for (const m of html.matchAll(blockRe)) {
    if (results.length >= maxResults) break;
    let href = m[1].replace(/&amp;/g, '&');
    try {
      const parsed = new URL(href.startsWith('//') ? `https:${href}` : href, 'https://html.duckduckgo.com');
      const uddg = parsed.searchParams.get('uddg');
      if (uddg) href = uddg;
      const target = new URL(href);
      if (target.protocol !== 'http:' && target.protocol !== 'https:') continue;
      const title = stripTags(m[2]);
      const snippet = stripTags(m[3] ?? '').slice(0, 260);
      if (title) results.push({ title, url: target.toString(), snippet });
    } catch {
      continue;
    }
  }
  return results;
}

/** Real headless web search via DuckDuckGo HTML endpoint (no API key required, SSRF-safe). */
export async function searchPublicWeb(query: string, maxResults = 8) {
  const q = query.trim();
  if (!q) throw new Error('Search query is required.');
  const cap = Math.min(15, Math.max(1, Math.floor(maxResults)));
  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(12_000),
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; GateLoom-Headless/1.0)',
      Accept: 'text/html',
    },
  });
  if (!res.ok) {
    throw new Error(`Web search returned HTTP ${res.status}.`);
  }
  const html = await readBoundedText(res, 350_000);
  const results = parseDuckDuckGoHtml(html, cap);
  return { query: q, count: results.length, results };
}

/** Headless URL fetch returning clean readable text, metadata, and resolved links (zero base64/images). */
export async function fetchCleanWebPage(rawUrl: string, maxChars = 10_000) {
  const target = validatePublicHttpUrl(rawUrl);
  const res = await fetch(target.toString(), {
    signal: AbortSignal.timeout(12_000),
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; GateLoom-Headless/1.0)',
      Accept: 'text/html,application/json,text/plain;q=0.9,*/*;q=0.5',
    },
  });
  const finalUrl = res.url || target.toString();
  validatePublicHttpUrl(finalUrl);
  const contentType = res.headers.get('content-type') ?? '';
  if (/^image\/|^video\/|^audio\/|^application\/octet-stream/i.test(contentType)) {
    return {
      url: finalUrl,
      statusCode: res.status,
      contentType,
      title: '',
      length: 0,
      truncated: false,
      text: `[binary ${contentType} omitted in headless text mode]`,
      links: [] as Array<{ href: string; text: string }>,
    };
  }
  const raw = await readBoundedText(res, 400_000);
  const isHtml = /html/i.test(contentType) || /<html[\s>]/i.test(raw.slice(0, 512));
  const title = isHtml ? stripTags(raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '') : '';
  const body = isHtml ? stripTags(raw) : raw.trim();
  const links = isHtml ? extractLinks(raw, finalUrl, 25) : [];
  const likelySpa = isHtml && body.length < 1500 && links.length === 0;
  const cap = Math.min(16_000, Math.max(500, Math.floor(maxChars)));
  return {
    url: finalUrl,
    statusCode: res.status,
    contentType,
    title,
    length: body.length,
    truncated: body.length > cap,
    text: body.slice(0, cap),
    links,
    ...(likelySpa
      ? {
          note: 'Page returned minimal static HTML with no links (likely JS-rendered SPA or bot check). Do NOT re-fetch this exact URL; use another source or summarize from available data.',
        }
      : {}),
  };
}

/** Headless same-origin BFS web crawler (SSRF-safe on every hop, bounded pages & depth). */
export async function crawlPublicSite(rawUrl: string, maxPages = 5, maxDepth = 1) {
  const start = validatePublicHttpUrl(rawUrl);
  const origin = start.origin;
  const pageCap = Math.min(10, Math.max(1, Math.floor(maxPages)));
  const depthCap = Math.min(2, Math.max(0, Math.floor(maxDepth)));
  const visited = new Set<string>();
  const queue: Array<{ url: string; depth: number }> = [{ url: start.toString(), depth: 0 }];
  const pages: Array<{ url: string; depth: number; statusCode: number; title: string; textPreview: string; linksCount: number; error?: string }> = [];
  const discovered = new Set<string>();

  while (queue.length > 0 && pages.length < pageCap) {
    const item = queue.shift()!;
    const cleanUrl = item.url.split('#')[0];
    if (visited.has(cleanUrl)) continue;
    visited.add(cleanUrl);
    try {
      const target = validatePublicHttpUrl(cleanUrl);
      if (target.origin !== origin) continue;
      const page = await fetchCleanWebPage(target.toString(), 2000);
      pages.push({
        url: page.url,
        depth: item.depth,
        statusCode: page.statusCode,
        title: page.title,
        textPreview: page.text.slice(0, 600),
        linksCount: page.links.length,
      });
      for (const link of page.links) {
        try {
          const parsed = new URL(link.href);
          if (parsed.origin === origin && !visited.has(link.href.split('#')[0])) {
            discovered.add(link.href.split('#')[0]);
            if (item.depth < depthCap) {
              queue.push({ url: link.href.split('#')[0], depth: item.depth + 1 });
            }
          }
        } catch {
          continue;
        }
      }
    } catch (err) {
      pages.push({
        url: cleanUrl,
        depth: item.depth,
        statusCode: 0,
        title: '',
        textPreview: '',
        linksCount: 0,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return {
    startUrl: start.toString(),
    origin,
    pagesCrawled: pages.length,
    pages,
    discoveredUrls: [...discovered].slice(0, 30),
  };
}

export async function capturePublicPageScreenshot(rawUrl: string, fullPage = false) {
  return withPlaywrightPage(rawUrl, async (page, consoleErrors) => {
    const png = await page.screenshot({ type: 'png', fullPage });
    return {
      url: page.url(),
      title: await page.title().catch(() => ''),
      fullPage,
      bytes: png.byteLength,
      consoleErrors,
      screenshotDataUrl: `data:image/png;base64,${png.toString('base64')}`,
    };
  });
}

export interface BrowserActionStep {
  action: 'click' | 'fill' | 'press' | 'wait';
  selector?: string;
  value?: string;
  ms?: number;
}

export async function runPlaywrightInteractions(
  rawUrl: string,
  steps: BrowserActionStep[],
  includeScreenshot = false,
) {
  return withPlaywrightPage(rawUrl, async (page, consoleErrors) => {
    const executed: string[] = [];
    for (const step of steps.slice(0, 12)) {
      if (step.action === 'wait') {
        const ms = Math.min(5000, Math.max(100, Math.floor(step.ms ?? 500)));
        await page.waitForTimeout(ms);
        executed.push(`wait ${ms}ms`);
      } else if (step.action === 'click' && step.selector) {
        await page.click(step.selector, { timeout: 5000 });
        executed.push(`click ${step.selector}`);
      } else if (step.action === 'fill' && step.selector && typeof step.value === 'string') {
        await page.fill(step.selector, step.value, { timeout: 5000 });
        executed.push(`fill ${step.selector}`);
      } else if (step.action === 'press' && step.selector && step.value) {
        await page.press(step.selector, step.value, { timeout: 5000 });
        executed.push(`press ${step.value} on ${step.selector}`);
      }
    }
    return {
      url: page.url(),
      title: await page.title().catch(() => ''),
      executed,
      consoleErrors,
      ...(includeScreenshot
        ? { note: 'Headless agent mode omits base64 screenshots to save CPU/RAM and tokens; use Live View for human visual inspection.' }
        : {}),
    };
  });
}
