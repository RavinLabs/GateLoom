/* Browser & Live URL Security Header Scanner routes (Level 1 default + Super Admin Level 2 toggle). */
import type { Express } from 'express';
import type { AuthDb } from '../auth/authDb.js';
import { scanUrlWithOptionalPlaywright } from '../browser/browserScanner.js';
import { extractSessionToken } from './auth.js';

let runtimeLevel2Override: boolean | null = null;

export function isLevel2BrowserEnabled(): boolean {
  if (runtimeLevel2Override !== null) return runtimeLevel2Override;
  return process.env.GATELOOM_ENABLE_BROWSER === '1';
}

export function setLevel2BrowserOverride(enabled: boolean): void {
  runtimeLevel2Override = enabled;
}

export function registerBrowserRoutes(app: Express, authDb?: AuthDb): void {
  app.get('/api/browser/status', (_req, res) => {
    const level2Enabled = isLevel2BrowserEnabled();
    res.json({
      level1: true,
      level2Enabled,
      mode: level2Enabled ? 'playwright' : 'headers',
    });
  });

  app.post('/api/admin/browser-mode', (req, res) => {
    if (!authDb) {
      res.status(503).json({ error: 'Auth DB unavailable.' });
      return;
    }
    const user = authDb.verifySession(extractSessionToken(req));
    if (!user || user.role !== 'super_admin') {
      res.status(403).json({ error: 'Super Admin access required.' });
      return;
    }
    const enabled = Boolean(req.body?.enabled);
    setLevel2BrowserOverride(enabled);
    authDb.logEvent(enabled ? 'admin_browser_l2_enabled' : 'admin_browser_l2_disabled', user.id, String(res.locals.requestId ?? ''));
    res.json({ level1: true, level2Enabled: enabled, mode: enabled ? 'playwright' : 'headers' });
  });

  app.post('/api/browser/scan', async (req, res) => {
    const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!url) {
      res.status(400).json({ error: 'Provide a URL to inspect (e.g. https://example.com).' });
      return;
    }
    try {
      const report = await scanUrlWithOptionalPlaywright(url, isLevel2BrowserEnabled());
      res.json(report);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Header scan failed.' });
    }
  });
}
