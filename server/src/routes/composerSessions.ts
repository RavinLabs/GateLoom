import type { Express, Request, Response } from 'express';
import { ComposerSessionsDb } from '../core/composerSessionsDb.js';
import { broadcastEvent } from '../core/events.js';

export function registerComposerSessionRoutes(
  app: Express,
  resolveTenant: (req: Request, res: Response) => string | null,
  db = new ComposerSessionsDb(),
): void {
  app.get('/api/composer/sessions', (req, res) => {
    const tenantId = resolveTenant(req, res);
    if (!tenantId) return;
    res.json({ sessions: db.list(tenantId) });
  });

  app.get('/api/composer/sessions/:id', (req, res) => {
    const tenantId = resolveTenant(req, res);
    if (!tenantId) return;
    const session = db.get(tenantId, req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Composer session not found.' });
      return;
    }
    res.json({ session });
  });

  app.put('/api/composer/sessions/:id', (req, res) => {
    const tenantId = resolveTenant(req, res);
    if (!tenantId) return;
    const body = (req.body ?? {}) as {
      title?: unknown;
      createdAt?: unknown;
      updatedAt?: unknown;
      messages?: unknown;
    };
    if (!Array.isArray(body.messages)) {
      res.status(400).json({ error: 'messages array is required.' });
      return;
    }
    const saved = db.upsert(tenantId, {
      id: req.params.id,
      title: typeof body.title === 'string' ? body.title : 'New session',
      createdAt: typeof body.createdAt === 'number' ? body.createdAt : Date.now(),
      updatedAt: typeof body.updatedAt === 'number' ? body.updatedAt : Date.now(),
      messageCount: body.messages.length,
      messages: body.messages,
    });
    if (!saved) {
      res.status(400).json({ error: 'Invalid session id or conflict with another tenant.' });
      return;
    }
    broadcastEvent('composer:sessions:changed', { action: 'upsert', id: saved.id, ts: Date.now() }, tenantId);
    res.json({ ok: true, session: saved });
  });

  app.patch('/api/composer/sessions/:id', (req, res) => {
    const tenantId = resolveTenant(req, res);
    if (!tenantId) return;
    const title = typeof (req.body as { title?: unknown })?.title === 'string' ? (req.body as { title: string }).title : '';
    if (!title.trim()) {
      res.status(400).json({ error: 'Non-empty title is required.' });
      return;
    }
    if (!db.rename(tenantId, req.params.id, title)) {
      res.status(404).json({ error: 'Composer session not found.' });
      return;
    }
    broadcastEvent('composer:sessions:changed', { action: 'rename', id: req.params.id, title: title.trim().slice(0, 120), ts: Date.now() }, tenantId);
    res.json({ ok: true, id: req.params.id, title: title.trim().slice(0, 120) });
  });

  app.delete('/api/composer/sessions/:id', (req, res) => {
    const tenantId = resolveTenant(req, res);
    if (!tenantId) return;
    if (!db.remove(tenantId, req.params.id)) {
      res.status(404).json({ error: 'Composer session not found.' });
      return;
    }
    broadcastEvent('composer:sessions:changed', { action: 'delete', id: req.params.id, ts: Date.now() }, tenantId);
    res.json({ ok: true, id: req.params.id });
  });
}
