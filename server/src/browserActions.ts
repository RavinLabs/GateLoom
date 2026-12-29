/* Safe, SSRF-protected browser inspection, extraction, screenshot, and interaction helpers for Composer LLM agents. */
import { validatePublicHttpUrl } from './browserScanner.js';
import { isLevel2BrowserEnabled } from './routes/browser.js';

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

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function inspectPublicPageDom(rawUrl: string) {
  const target = validatePublicHttpUrl(rawUrl);
  const res = await fetch(target.toString(), {
    signal: AbortSignal.timeout(10_000),
    headers: { 'User-Agent': 'GateLoom-Browser-Agent/1.0' },
  });
  const finalUrl = res.url || target.toString();
  validatePublicHttpUrl(finalUrl);
  const html = (await res.text()).slice(0, 300_000);
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? '';
  const metaDesc = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1] ?? '';
  const headings = [...html.matchAll(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/gi)].map((m) => stripTags(m[1])).filter(Boolean).slice(0, 15);
  const links = [...html.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)]
    .map((m) => ({ href: m[1], text: stripTags(m[2]).slice(0, 60) }))
    .slice(0, 20);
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
  const html = (await res.text()).slice(0, 300_000);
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
    const png = includeScreenshot ? await page.screenshot({ type: 'png', fullPage: false }) : null;
    return {
      url: page.url(),
      title: await page.title().catch(() => ''),
      executed,
      consoleErrors,
      ...(png ? { screenshotDataUrl: `data:image/png;base64,${png.toString('base64')}` } : {}),
    };
  });
}
