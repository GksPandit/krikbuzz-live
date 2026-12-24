import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createEngine } from '../src/services/engine.js';
import { createCricketApi, normalizeMatch, normalizePlayer } from '../src/services/cricketApi.js';
import { buildScorecard, describeResult } from '../src/services/scorecard.js';
import { nextBall } from '../src/services/score.js';
import { memoryStore } from './memoryStore.js';

// Everything below is synthetic TEST DATA ("Team Alpha"), not real fixtures or scores.
const KEY = '11111111-2222-3333-4444-555555555555';
const G = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const fixture = [
  { id: G(1), name: 'Team Alpha vs Team Beta', matchType: 't20', status: 'Team Alpha won by 5 runs', venue: 'Test Ground', date: '2030-01-10', dateTimeGMT: '2030-01-10T10:00:00', teams: ['Team Alpha', 'Team Beta'], teamInfo: [{ name: 'Team Alpha', shortname: 'TA', img: 'https://example.test/a.png' }, { name: 'Team Beta', shortname: 'TB', img: 'http://insecure.test/b.png' }], score: [{ r: 150, w: 8, o: 20, inning: 'Team Alpha Inning 1' }], series_id: G(9), matchStarted: true, matchEnded: true },
  { id: G(2), name: 'Team Gamma vs Team Delta', matchType: 'odi', status: 'Match not started', venue: 'Other Ground', date: '2030-02-01', dateTimeGMT: '2030-02-01T09:00:00', teams: ['Team Gamma', 'Team Delta'], score: [], series_id: G(8), matchStarted: false, matchEnded: false },
  { id: G(3), name: 'Team Alpha vs Team Delta', matchType: 't20', status: 'Day 1: live', venue: 'Test Ground', date: '2030-01-11', dateTimeGMT: '2030-01-11T10:00:00', teams: ['Team Alpha', 'Team Delta'], score: [{ r: 20, w: 1, o: 2.1, inning: 'Team Alpha Inning 1' }], series_id: G(9), matchStarted: true, matchEnded: false },
];
const ok = (data, hitsToday = 3) => ({ ok: true, status: 200, json: async () => ({ status: 'success', data, info: { hitsToday, hitsLimit: 100 } }) });

async function boot(fetchFn, apiOpts = {}) {
  const store = memoryStore();
  await store.create('demo', ['India', 'Australia']);
  let prev;
  for (const o of [4, 6, 'W', 1, 'wd', 0, 0, 0, 0, 0, 0, 0, 0]) { prev = nextBall(prev, 'demo', Math.random, o); await store.insert(prev); }
  const cricketApi = createCricketApi({ apiKey: fetchFn ? KEY : undefined, fetchFn, ...apiOpts });
  return { store, cricketApi, app: createApp({ users: {}, secret: 'x'.repeat(32), store, engine: createEngine(store, () => {}), cricketApi }) };
}

test('scorecard: batting, bowling, maidens, fall of wickets, partnerships', async () => {
  const { store, app } = await boot();
  const res = await request(app).get('/api/matches/demo/scorecard');
  assert.equal(res.status, 200);
  const inn = res.body.innings[0];
  assert.deepEqual([inn.battingTeam, inn.bowlingTeam, inn.runs, inn.wickets, inn.overs, inn.extras], ['India', 'Australia', 12, 1, '2.0', 1]);
  assert.deepEqual(inn.batting.find(b => b.name === 'Batter 1'), { name: 'Batter 1', runs: 10, balls: 3, fours: 1, sixes: 1, out: true, wicketBy: 'Bowler 1', strikeRate: 333.33 });
  const [b1, b2] = inn.bowling;
  assert.deepEqual([b1.name, b1.overs, b1.maidens, b1.runs, b1.wickets, b1.economy, b1.wides], ['Bowler 1', '1.0', 0, 12, 1, 12, 1]);
  assert.deepEqual([b2.name, b2.overs, b2.maidens, b2.runs, b2.economy], ['Bowler 2', '1.0', 1, 0, 0]);
  assert.deepEqual(inn.fallOfWickets, [{ wicket: 1, batter: 'Batter 1', runs: 10, overs: '0.3' }]);
  assert.deepEqual(inn.partnerships.map(p => [p.wicket, p.runs, p.balls, p.unbeaten]), [[1, 10, 3, false], [2, 2, 9, true]]);
  assert.equal(res.body.result, null);
  assert.equal((await request(app).get('/api/matches/nope/scorecard')).status, 404);
  assert.deepEqual((await request(app).get('/api/matches/demo/scorecard')).body.innings.length, 1);
  await store.create('fresh', ['A', 'B']);
  assert.deepEqual((await request(app).get('/api/matches/fresh/scorecard')).body.innings, []);
});

test('match result text', () => {
  const a = { battingTeam: 'X', runs: 150, wickets: 8, completed: true };
  assert.equal(describeResult(a, { battingTeam: 'Y', runs: 151, wickets: 4, completed: true }), 'Y won by 6 wickets');
  assert.equal(describeResult(a, { battingTeam: 'Y', runs: 130, wickets: 10, completed: true }), 'X won by 20 runs');
  assert.equal(describeResult(a, { battingTeam: 'Y', runs: 150, wickets: 9, completed: true }), 'Match tied');
  assert.equal(describeResult(a, { battingTeam: 'Y', runs: 90, wickets: 3, completed: false }), null);
  assert.equal(describeResult(a, undefined), null);
});

test('provider data is normalised, never invented', () => {
  const [done, upcoming, live] = fixture.map(normalizeMatch);
  assert.deepEqual([done.state, upcoming.state, live.state], ['completed', 'upcoming', 'live']);
  assert.deepEqual(done.teams[0], { name: 'Team Alpha', shortname: 'TA', img: 'https://example.test/a.png' });
  assert.equal(done.teams[1].img, null); // non-https image rejected
  assert.deepEqual(live.score, [{ inning: 'Team Alpha Inning 1', runs: 20, wickets: 1, overs: 2.1 }]);
  assert.equal(normalizeMatch({ id: 'x', teams: ['A', 'B'], status: 'A won by 3 runs' }).state, 'completed');
  assert.equal(normalizeMatch({ id: 'x', teams: [], status: 'x' }).venue, null);
  const stamp = h => new Date(Date.now() + h * 3600e3).toISOString().slice(0, 19);
  const conflicting = { id: 'c', teams: ['A', 'B'], status: 'Match starts at 02:30 GMT', matchStarted: true };
  assert.equal(normalizeMatch({ ...conflicting, dateTimeGMT: stamp(-72) }).state, 'stale'); // flagged live but never started, days ago
  assert.equal(normalizeMatch({ ...conflicting, dateTimeGMT: stamp(2) }).state, 'upcoming'); // the status text wins over the flag
  assert.equal(normalizeMatch({ id: 'd', teams: [], status: 'x', matchStarted: false, dateTimeGMT: stamp(-72) }).state, 'stale');
  const toss = { id: 't', teams: ['A', 'B'], status: 'Match reduced to 45 overs - A opt to bowl', matchStarted: false, dateTimeGMT: null };
  assert.deepEqual([normalizeMatch(toss).state, normalizeMatch(toss).stateInferred], ['live', true]); // toss done = under way
  assert.equal(normalizeMatch({ ...toss, dateTimeGMT: stamp(-72) }).state, 'stale');
  assert.equal(normalizeMatch({ ...toss, status: 'Match not started', dateTimeGMT: stamp(5) }).state, 'upcoming');
  const p = normalizePlayer({ id: G(5), name: 'Test Player', country: 'Testland' });
  assert.deepEqual([p.role, p.image, p.stats, p.unavailable], [null, null, [], ['recentPerformances', 'playingXI']]);
  assert.deepEqual(normalizePlayer({ id: G(5), name: 'P', stats: [{ fn: 'batting', matchtype: 't20', stat: 'runs', value: 5 }, { fn: 'x' }] }).stats, [{ category: 'batting', format: 't20', name: 'runs', value: '5' }]);
});

test('without a provider key the platform still works and says why', async () => {
  const { app } = await boot();
  const list = await request(app).get('/api/cricket/matches');
  assert.equal(list.status, 200);
  assert.deepEqual(list.body.matches, []); // simulated matches are hidden by default
  const demo = await request(app).get('/api/cricket/matches?includeDemo=1');
  assert.deepEqual(demo.body.matches.map(m => [m.id, m.source]), [['demo', 'simulator']]);
  assert.equal(list.body.provider.ok, false);
  assert.equal(list.body.provider.code, 'not_configured');
  for (const path of ['series', 'teams', 'players?search=kohli', `players/${G(5)}`, `matches/${G(1)}`]) {
    const r = await request(app).get(`/api/cricket/${path}`);
    assert.equal(r.status, 503, path);
    assert.equal(r.body.code, 'not_configured');
  }
  const detail = await request(app).get('/api/cricket/matches/demo');
  assert.equal(detail.body.match.source, 'simulator');
  assert.equal(detail.body.scorecard.innings.length, 1);
});

test('provider lists: filters, caching, request shape and key safety', async () => {
  const calls = [];
  const { app } = await boot(async url => { calls.push(url); return ok(fixture); }, { matchPages: 1 });
  const get = q => request(app).get(`/api/cricket/matches${q}`);
  const all = await get('');
  assert.equal(all.body.provider.ok, true);
  assert.deepEqual(all.body.matches.map(m => m.id), [G(3), G(2), G(1)]); // live, nearest upcoming, results
  assert.equal((await get('?includeDemo=1')).body.matches.length, 4);
  assert.deepEqual((await get('?state=completed')).body.matches.map(m => m.id), [G(1)]);
  assert.deepEqual((await get('?state=upcoming&team=gamma')).body.matches.map(m => m.id), [G(2)]);
  assert.deepEqual((await get(`?series=${G(9)}`)).body.matches.map(m => m.id), [G(3), G(1)]); // newest first
  assert.deepEqual((await get('?date=2030-02-01')).body.matches.map(m => m.id), [G(2)]);
  assert.equal((await get('?state=bogus')).status, 400);
  assert.equal((await get('?date=1-2-3')).status, 400);
  assert.equal(calls.filter(u => u.includes('/matches?')).length, 1); // everything after the first came from the cache
  const listCall = calls.find(u => u.includes('/matches?'));
  assert.ok(listCall.startsWith('https://api.cricapi.com/v1/matches?') && listCall.includes(`apikey=${KEY}`));
  assert.ok(calls.some(u => u.includes('/currentMatches?')));
  assert.ok(!JSON.stringify(all.body).includes(KEY)); // the key never reaches a browser
});

test('provider failures: stale data, daily budget, provider errors and bad input', async () => {
  let mode = 'ok', t = 0;
  const fetchFn = async () => mode === 'ok' ? ok(fixture) : mode === '429' ? { ok: false, status: 429, json: async () => ({}) }
    : { ok: true, status: 200, json: async () => ({ status: 'failure', reason: `Invalid API Key ${KEY}` }) };
  const { app } = await boot(fetchFn, { now: () => t });
  assert.equal((await request(app).get('/api/cricket/matches')).body.provider.stale, false);
  t += 31 * 60e3; mode = '429'; // cache expired and the provider is rate limiting
  const stale = (await request(app).get('/api/cricket/matches')).body;
  assert.deepEqual([stale.provider.ok, stale.provider.stale, stale.matches.length], [true, true, 3]);
  assert.equal((await request(app).get('/api/cricket/series')).status, 503); // nothing saved for this one

  const bad = await boot(async () => ({ ok: true, status: 200, json: async () => ({ status: 'failure', reason: `Invalid API Key ${KEY}` }) }));
  const r = await request(bad.app).get('/api/cricket/series');
  assert.equal(r.status, 502);
  assert.ok(!JSON.stringify(r.body).includes(KEY));

  const tiny = await boot(async () => ok([], 0), { dailyBudget: 2 });
  assert.equal((await request(tiny.app).get('/api/cricket/series')).status, 200);
  assert.equal((await request(tiny.app).get('/api/cricket/players?search=ab')).status, 200);
  const over = await request(tiny.app).get('/api/cricket/players?search=cd');
  assert.deepEqual([over.status, over.body.code], [503, 'budget_exhausted']);
  assert.deepEqual(tiny.cricketApi.usage(), { used: 2, budget: 2 });

  const { app: app2 } = await boot(async () => ok({ id: G(5), name: 'Test Player', country: 'Testland' }));
  assert.equal((await request(app2).get('/api/cricket/players?search=a')).status, 400);
  assert.equal((await request(app2).get('/api/cricket/players/not-a-guid')).status, 400);
  const prof = await request(app2).get(`/api/cricket/players/${G(5)}`);
  assert.deepEqual([prof.status, prof.body.player.name, prof.body.player.image], [200, 'Test Player', null]);
  assert.equal((await request(app2).get('/api/cricket/matches/BAD ID!')).status, 400);
  assert.equal((await request(app2).get('/api/cricket/matches/missing')).status, 404);
});

test('provider scorecard (ASSUMED shape), teams and honest fallbacks', async () => {
  const card = { scorecard: [{ inning: 'Team Alpha Inning 1',
    batting: [{ batsman: { id: 'x', name: 'Test Batter' }, 'dismissal-text': 'not out', r: 50, b: 30, '4s': 5, '6s': 2, sr: 166.67 }, { batsman: { name: 'Row Without Runs' } }],
    bowling: [{ bowler: { name: 'Test Bowler' }, o: 4, m: 0, r: 30, w: 2, eco: 7.5 }] }] };
  const urls = [];
  const provider = (fantasy, scorecard) => async url => {
    urls.push(url);
    if (url.includes('/match_scorecard?')) return typeof scorecard === 'function' ? scorecard() : ok(scorecard);
    if (url.includes('/match_info?')) return ok({ ...fixture[0], fantasyEnabled: fantasy });
    return ok(fixture);
  };
  const detail = async (fantasy, scorecard) => { const { app } = await boot(provider(fantasy, scorecard)); return (await request(app).get(`/api/cricket/matches/${G(1)}`)).body; };

  const good = await detail(true, card);
  assert.equal(good.providerScorecard.length, 1);
  assert.deepEqual(good.providerScorecard[0].batting, [{ name: 'Test Batter', dismissal: 'not out', runs: 50, balls: 30, fours: 5, sixes: 2, strikeRate: 166.67 }]);
  assert.deepEqual(good.providerScorecard[0].bowling, [{ name: 'Test Bowler', overs: 4, maidens: 0, runs: 30, wickets: 2, economy: 7.5 }]);
  assert.equal(good.scorecardNote, null);

  urls.length = 0;
  const off = await detail(false, card);
  assert.equal(off.providerScorecard, null);
  assert.match(off.scorecardNote, /not available from the connected data provider/);
  assert.ok(!urls.some(u => u.includes('match_scorecard'))); // no wasted hit when the provider has no scorecard

  assert.match((await detail(true, { weird: true })).scorecardNote, /format this app does not recognise/);
  const failed = await detail(true, () => ({ ok: true, status: 200, json: async () => ({ status: 'failure', reason: `Not allowed ${KEY}` }) }));
  assert.match(failed.scorecardNote, /^Scorecard unavailable/);
  assert.ok(!JSON.stringify(failed).includes(KEY));
  assert.equal(failed.match.id, G(1)); // the match itself still loads

  const { app } = await boot(provider(true, card));
  const teams = (await request(app).get('/api/cricket/teams')).body.teams;
  assert.deepEqual(teams.map(t => t.name), ['Team Alpha', 'Team Beta', 'Team Delta', 'Team Gamma']);
  assert.deepEqual([teams[0].shortname, teams[0].img, teams[1].img], ['TA', 'https://example.test/a.png', null]);
});

test('tracked series add their fixtures without extra pages', async () => {
  const urls = [];
  const sigma = { id: G(7), name: 'Team Sigma vs Team Omega', matchType: 't20', status: 'Match not started', teams: ['Team Sigma', 'Team Omega'], dateTimeGMT: new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 19), matchStarted: false, matchEnded: false };
  const { app } = await boot(async url => {
    urls.push(url);
    if (url.includes('/series_info?')) return ok({ info: { id: G(8), name: 'Test Tour' }, matchList: [sigma] });
    return ok([]);
  }, { matchPages: 1, seriesIds: [G(8)] });
  const body = (await request(app).get('/api/cricket/matches?state=upcoming')).body;
  assert.deepEqual(body.matches.map(m => [m.id, m.seriesId]), [[G(7), G(8)]]);
  assert.ok(urls.some(u => u.includes('/series_info?') && u.includes(`id=${G(8)}`)));
  assert.equal(urls.filter(u => u.includes('/matches?')).length, 1);
});
