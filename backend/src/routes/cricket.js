import { Router } from 'express';
import { z } from 'zod';
import { ProviderError, normalizeMatch, normalizePlayer, normalizeScorecard } from '../services/cricketApi.js';
import { buildScorecard } from '../services/scorecard.js';
import { createLimiter } from '../services/limiter.js';

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const query = z.object({ state: z.enum(['live', 'upcoming', 'completed']).optional(), team: z.string().trim().max(40).optional(),
  series: z.string().regex(GUID).optional(), includeDemo: z.literal('1').optional(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() });
const NOTE = 'A full batting and bowling scorecard is not available from the connected data provider.';

const simMatch = (m, last) => ({ id: m._id, source: 'simulator', name: `${m.teams[0]} vs ${m.teams[1]}`, format: 'T20 (simulated)',
  status: m.status === 'completed' ? 'Completed (simulated)' : m.status === 'stopped' ? 'Paused by admin (simulated)' : 'Live (simulated)',
  state: m.status === 'completed' ? 'completed' : 'live', venue: null, date: m.createdAt ?? null,
  dateTimeGMT: m.createdAt ? new Date(m.createdAt).toISOString() : null, teams: m.teams.map(name => ({ name, shortname: null, img: null })),
  score: last ? [{ inning: `Innings ${last.innings}`, runs: last.score.runs, wickets: last.score.wickets, overs: last.score.overs }] : [], seriesId: null });

export function cricketRoutes({ store, cricketApi, logger = console }) {
  const router = Router(), limiter = createLimiter(120, 60000);
  const fail = (res, e) => {
    if (!(e instanceof ProviderError)) throw e;
    if (e.code === 'rate_limited') res.set('Retry-After', '60');
    res.status(e.code === 'provider_error' ? 502 : 503).json({ error: e.message, code: e.code });
  };
  router.use((req, res, next) => {
    const hit = limiter.hit(req.ip);
    if (hit.ok) return next();
    res.set('Retry-After', String(hit.retryAfter));
    res.status(429).json({ error: 'Too many requests', retryAfter: hit.retryAfter });
  });

  router.get('/status', (req, res) => res.json({ providerConfigured: cricketApi.configured, usage: cricketApi.usage() }));

  router.get('/matches', async (req, res) => {
    const q = query.safeParse(req.query);
    if (!q.success) return res.status(400).json({ error: 'Invalid filter: state, team, series (id) or date (YYYY-MM-DD)' });
    const { state, team, series, date, includeDemo } = q.data;
    // simulated matches are hidden unless explicitly requested
    const sims = includeDemo ? await Promise.all((await store.list()).map(async m => simMatch(m, await store.last(m._id)))) : [];
    let remote = [], provider = { ok: true };
    try {
      const r = await cricketApi.allMatches();
      remote = (r.data ?? []).map(normalizeMatch);
      provider = { ok: true, cached: r.cached, stale: r.stale, partial: r.partial, fetchedAt: r.fetchedAt };
    } catch (e) { // the simulator matches are still returned
      provider = { ok: false, code: e.code ?? 'provider_error', message: e.code ? e.message : 'Cricket data provider error' };
      if (!e.code) logger.warn(`[cricket] unexpected provider failure: ${e.message}`);
    }
    const when = m => (m.dateTimeGMT ?? m.date ?? '');
    const picked = [...sims, ...remote]
      .filter(m => !state || m.state === state)
      .filter(m => !team || m.teams.some(t => t.name.toLowerCase().includes(team.toLowerCase())))
      .filter(m => !series || m.seriesId === series)
      .filter(m => !date || when(m).slice(0, 10) === date);
    const group = (st, asc) => picked.filter(m => m.state === st).sort((a, b) => (asc ? when(a).localeCompare(when(b)) : when(b).localeCompare(when(a))));
    // live first, then the NEAREST upcoming fixtures, then the latest results
    const matches = [...group('live'), ...group('upcoming', true), ...group('completed'), ...group('stale')].slice(0, 100);
    res.json({ matches, provider });
  });

  router.get('/matches/:id', async (req, res) => {
    const { id } = req.params;
    if (GUID.test(id)) {
      try {
        const r = await cricketApi.matchInfo(id);
        const match = normalizeMatch(r.data);
        let providerScorecard = null, scorecardNote = NOTE;
        if (match.fantasyEnabled !== false) { // the provider only has scorecards for fantasy-enabled matches
          try {
            providerScorecard = normalizeScorecard((await cricketApi.matchScorecard(id)).data);
            if (!providerScorecard) scorecardNote = 'The provider returned a scorecard in a format this app does not recognise.';
          } catch (e) { if (!(e instanceof ProviderError)) throw e; scorecardNote = `Scorecard unavailable: ${e.message}`; }
        }
        return res.json({ match, scorecard: null, providerScorecard, scorecardNote: providerScorecard ? null : scorecardNote, provider: { cached: r.cached, stale: r.stale, fetchedAt: r.fetchedAt } });
      } catch (e) { return fail(res, e); }
    }
    if (!/^[a-z0-9-]{1,30}$/.test(id)) return res.status(400).json({ error: 'Invalid match id' });
    const m = await store.get(id);
    if (!m) return res.status(404).json({ error: 'Match not found' });
    const last = await store.last(id);
    const balls = last ? await store.ballsFrom(id, (Math.ceil(last.innings / 2) - 1) * 2 + 1) : [];
    res.json({ match: simMatch(m, last), scorecard: last ? buildScorecard(m, balls) : null });
  });

  router.get('/teams', async (req, res) => { // teams that appear in the provider's match lists
    let r;
    try { r = await cricketApi.allMatches(); } catch (e) { return fail(res, e); }
    const teams = new Map();
    for (const m of (r.data ?? []).map(normalizeMatch)) for (const t of m.teams) {
      const cur = teams.get(t.name) ?? { ...t, matches: 0 };
      teams.set(t.name, { ...cur, shortname: cur.shortname ?? t.shortname, img: cur.img ?? t.img, matches: cur.matches + 1 });
    }
    res.json({ teams: [...teams.values()].sort((a, b) => a.name.localeCompare(b.name)), provider: { stale: r.stale } });
  });

  router.get('/series', async (req, res) => {
    try {
      const r = await cricketApi.series();
      res.json({ series: (r.data ?? []).map(s => ({ id: s.id, name: s.name, startDate: s.startDate ?? null, endDate: s.endDate ?? null })), provider: { cached: r.cached, stale: r.stale } });
    } catch (e) { fail(res, e); }
  });

  router.get('/players', async (req, res) => {
    const s = z.string().trim().min(2).max(40).safeParse(req.query.search);
    if (!s.success) return res.status(400).json({ error: 'search must be 2-40 characters' });
    try {
      const r = await cricketApi.players(s.data);
      res.json({ players: (r.data ?? []).map(p => ({ id: p.id, name: p.name, country: p.country ?? null })), provider: { cached: r.cached, stale: r.stale } });
    } catch (e) { fail(res, e); }
  });

  router.get('/players/:id', async (req, res) => {
    if (!GUID.test(req.params.id)) return res.status(400).json({ error: 'Invalid player id' });
    try {
      const r = await cricketApi.player(req.params.id);
      if (!r.data?.id) return res.status(404).json({ error: 'Player not found' });
      res.json({ player: normalizePlayer(r.data), provider: { cached: r.cached, stale: r.stale } });
    } catch (e) { fail(res, e); }
  });
  return router;
}

export function scorecardRoutes({ store }) {
  const router = Router();
  router.get('/:id/scorecard', async (req, res) => {
    const match = await store.get(req.params.id);
    if (!match) return res.status(404).json({ error: 'Match not found' });
    const last = await store.last(req.params.id);
    if (!last) return res.json({ teams: match.teams, status: match.status, innings: [], currentInnings: null, result: null, latestBall: 0 });
    res.json(buildScorecard(match, await store.ballsFrom(req.params.id, (Math.ceil(last.innings / 2) - 1) * 2 + 1)));
  });
  return router;
}
