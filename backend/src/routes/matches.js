import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { wire, parseSeq } from '../services/hub.js';
import { BUCKETS, openOver } from '../services/predictions.js';

const idSchema = z.string().regex(/^[a-z0-9-]{1,30}$/);
const team = z.string().trim().min(1).max(30);
const body = z.object({ action: z.enum(['start', 'stop']).default('start'), teams: z.tuple([team, team]).optional() });

const predictionBody = z.object({ innings: z.number().int().min(1), over: z.number().int().min(0).max(19), bucket: z.enum(BUCKETS) });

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
  const auth = requireAuth(users, secret);
  router.post('/:id/predictions', auth, async (req, res) => {
    const input = predictionBody.safeParse(req.body ?? {});
    if (!input.success) return res.status(400).json({ error: 'innings, over and bucket (0-5, 6-10, 11+) are required' });
    const matchId = req.params.id, p = input.data;
    const match = await store.get(matchId);
    if (!match) return res.status(404).json({ error: 'Match not found' });
    if (match.status !== 'live') return res.status(409).json({ error: 'Match is not live' });
    const open = openOver(await store.last(matchId));
    if (p.innings !== open.innings || p.over !== open.over)
      return res.status(409).json({ error: `Predictions are open only for innings ${open.innings}, over ${open.over}` });
    let row;
    try { row = await store.createPrediction({ ...p, matchId, userId: String(req.user._id), username: req.user.name }); }
    catch (e) {
      if (e.code === 11000) return res.status(409).json({ error: 'You already predicted this over' });
      throw e;
    }
    if (await store.hasBall(matchId, p.innings, p.over)) { // the over started while we were saving
      await store.deletePrediction(row._id);
      return res.status(409).json({ error: 'This over has already started' });
    }
    res.status(201).json({ prediction: p });
  });
  router.get('/:id/predictions/me', auth, async (req, res) =>
    res.json({ predictions: await store.mine(String(req.user._id), req.params.id) }));
  router.get('/:id/leaderboard', async (req, res) => {
    if (!(await store.get(req.params.id))) return res.status(404).json({ error: 'Match not found' });
    let rank = 0, prev = null;
    const leaderboard = (await store.leaderboard(req.params.id)).map((r, i) => {
      if (r.points !== prev) { rank = i + 1; prev = r.points; } // equal points share a rank
      return { rank, ...r };
    });
    res.json({ leaderboard });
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
