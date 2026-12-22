import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { wire, parseSeq } from '../services/hub.js';

const idSchema = z.string().regex(/^[a-z0-9-]{1,30}$/);
const team = z.string().trim().min(1).max(30);
const body = z.object({ action: z.enum(['start', 'stop']).default('start'), teams: z.tuple([team, team]).optional() });

export function matchRoutes({ store, engine, users, secret }) {
  const router = Router();
  router.get('/', async (req, res) => {
    const matches = await Promise.all((await store.list()).map(async m => {
      const b = await store.last(m._id);
      return { id: m._id, teams: m.teams, status: m.status, innings: b?.innings ?? 1, score: b?.score ?? null, lastSeq: b?.seq ?? 0 };
    }));
    res.json({ matches });
  });
  router.get('/:id/balls', async (req, res) => {
    const since = req.query.since === undefined ? 0 : parseSeq(req.query.since);
    if (since === null) return res.status(400).json({ error: 'since must be a whole number' });
    if (!(await store.get(req.params.id))) return res.status(404).json({ error: 'Match not found' });
    res.json({ balls: (await store.since(req.params.id, since)).map(wire) });
  });
  router.post('/:id/simulate', requireAuth(users, secret), requireRole('admin'), async (req, res) => {
    const id = idSchema.safeParse(req.params.id), input = body.safeParse(req.body ?? {});
    if (!id.success || !input.success) return res.status(400).json({ error: 'Invalid match id or body' });
    const { action, teams } = input.data;
    const match = await store.get(id.data);
    if (action === 'stop') {
      if (id.data === 'demo') return res.status(409).json({ error: 'The demo match is always live' });
      if (!match) return res.status(404).json({ error: 'Match not found' });
      await store.setStatus(id.data, 'stopped');
      engine.stop(id.data);
      return res.json({ id: id.data, status: 'stopped' });
    }
    if (!match && !teams) return res.status(400).json({ error: 'teams are required for a new match' });
    if (match?.status === 'completed') return res.status(409).json({ error: 'Match is completed' });
    if (!match) await store.create(id.data, teams);
    else await store.setStatus(id.data, 'live');
    engine.start(id.data);
    res.json({ id: id.data, status: 'live' });
  });
  return router;
}
