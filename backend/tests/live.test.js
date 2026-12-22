import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import WebSocket from 'ws';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { nextBall } from '../src/services/score.js';
import { createHub } from '../src/services/hub.js';
import { createEngine } from '../src/services/engine.js';
import { createApp } from '../src/app.js';

function memory() {
  const matches = new Map(), balls = [];
  return { balls,
    list: async () => [...matches.values()], get: async id => matches.get(id),
    create: async (id, teams) => matches.set(id, { _id: id, teams, status: 'live' }),
    setStatus: async (id, status) => { matches.get(id).status = status; },
    claim: async (id, owner) => { const m = matches.get(id); m.owner ??= owner; return m.owner === owner && m.status === 'live'; },
    saveState: async () => {},
    insert: async b => { assert.ok(!balls.some(x => x.matchId === b.matchId && x.seq === b.seq)); balls.push(b); },
    since: async (id, seq) => { const r = balls.filter(b => b.matchId === id && b.seq > seq); await wait(50); return r; },
    last: async id => balls.filter(b => b.matchId === id).at(-1) };
}
const wait = ms => new Promise(r => setTimeout(r, ms));
const from = (state, o) => nextBall({ seq: 1, state: { innings: 1, target: null, runs: 80, wickets: 2, legal: 65, striker: 3, nonStriker: 4, ...state } }, 'm', Math.random, o);

test('runs, wickets, extras, overs and innings', () => {
  assert.equal(from({}, 4).score.runs, 84);
  assert.equal(from({}, 0).score.overs, '11.0');
  for (const o of ['wd', 'nb']) assert.deepEqual([from({}, o).score.overs, from({}, o).score.runs], ['10.5', 81]);
  assert.equal(from({}, 'W').score.wickets, 3);
  const chase = from({ wickets: 10 }, 0);
  assert.deepEqual([chase.innings, chase.score.target, chase.score.runs], [2, 81, 0]);
});

test('50 clients, replay during live balls, admin control, one simulator', async () => {
  const store = memory(), hub = createHub(store), secret = 'x'.repeat(32);
  const engine = createEngine(store, hub.broadcast, 1e6);
  const users = { findById: async id => ({ _id: id, role: id }) };
  const app = createApp({ users, secret, store, engine });
  const server = createServer(app);
  hub.attach(server);
  await engine.resume();
  await new Promise(r => server.listen(0, r));
  for (let i = 0; i < 5; i++) await engine.tick('demo');

  let worst = 0;
  const clients = Array.from({ length: 50 }, () => {
    const c = { seqs: [], ws: new WebSocket(`ws://localhost:${server.address().port}/ws?matchId=demo&since=2`) };
    c.ws.on('message', m => { const b = JSON.parse(m); c.seqs.push(b.seq); if (b.seq > 5) worst = Math.max(worst, Date.now() - b.ts); });
    return c;
  });
  await Promise.all(clients.map(c => new Promise(r => c.ws.on('open', r))));
  for (let i = 0; i < 3; i++) await engine.tick('demo'); // arrive while replay is pending
  await wait(300);
  for (const c of clients) assert.deepEqual(c.seqs, [3, 4, 5, 6, 7, 8]);
  console.log('worst latency ms (includes forced 50 ms replay delay):', worst);

  const other = createEngine(store, () => assert.fail('second simulator broadcast'), 1e6);
  other.start('demo');
  await other.tick('demo');
  assert.equal(store.balls.length, 8);

  const post = (role, body) => { const r = request(app).post('/api/matches/test/simulate'); if (role) r.set('Authorization', `Bearer ${jwt.sign({}, secret, { subject: role })}`); return r.send(body); };
  assert.equal((await post(null)).status, 401);
  assert.equal((await post('fan')).status, 403);
  assert.equal((await post('admin', { teams: ['A', 'B'] })).status, 200);
  assert.equal((await post('admin', { action: 'stop' })).body.status, 'stopped');
  assert.equal((await request(app).get('/api/matches/demo/balls?since=6')).body.balls.length, 2);

  clients.forEach(c => c.ws.close()); engine.close(); other.close(); server.close();
});
