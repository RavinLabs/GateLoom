/* Browser & Live URL Security Header Scanner routes (Level 1 default + Level 2 flag). */
import type { Express } from 'express';
import { scanUrlSecurityHeaders } from '../browserScanner.js';

let runtimeLevel2Override: boolean | null = null;

export function isLevel2BrowserEnabled(): boolean {
  if (runtimeLevel2Override !== null) return runtimeLevel2Override;
  return process.env.GATELOOM_ENABLE_BROWSER === '1';
}

export function setLevel2BrowserOverride(enabled: boolean): void {
  runtimeLevel2Override = enabled;
}

export function registerBrowserRoutes(app: Express): void {
  app.get('/api/browser/status', (_req, res) => {
    const level2Enabled = isLevel2BrowserEnabled();
    res.json({
      level1: true,
      level2Enabled,
      mode: level2Enabled ? 'playwright' : 'headers',
    });
  });

  app.post('/api/browser/scan', async (req, res) => {
    const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!url) {
      res.status(400).json({ error: 'Provide a URL to inspect (e.g. https://example.com).' });
      return;
    }
    try {
      const report = await scanUrlSecurityHeaders(url);
      res.json(report);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Header scan failed.' });
    }
  });
}
