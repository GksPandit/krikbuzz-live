import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { createEngine } from '../src/services/engine.js';
import { createGemini } from '../src/services/gemini.js';
import { createCommentator } from '../src/services/commentary.js';
import { buildFacts, isGrounded } from '../src/services/facts.js';
import { nextBall } from '../src/services/score.js';
import { memoryStore } from './memoryStore.js';

const secret = 'x'.repeat(32), quiet = { info() {}, warn() {} };
const bearer = id => `Bearer ${jwt.sign({}, secret, { subject: id })}`;
const reply = text => async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) });
const users = { findById: async id => ({ _id: id, name: id, role: 'fan' }) };

// Over 0: 4, 6, W, 1, wide, 0  =>  12/1 after 0.5 overs. Batter 1: 10 (3 balls). Batter 3: 1. Batter 2: 0.
async function setup({ fetchFn, apiKey = fetchFn ? 'k' : undefined, askLimits } = {}) {
  const store = memoryStore();
  await store.create('demo', ['India', 'Australia']);
  await store.create('empty', ['A', 'B']);
  let prev;
  for (const o of [4, 6, 'W', 1, 'wd', 0]) { prev = nextBall(prev, 'demo', Math.random, o); await store.insert(prev); }
  const gemini = createGemini({ apiKey, fetchFn });
  const app = createApp({ users, secret, store, engine: createEngine(store, () => {}), gemini, askLimits });
  const ask = (id, question, match = 'demo') => request(app).post(`/api/matches/${match}/ask`).set('Authorization', bearer(id)).send({ question });
  return { store, app, ask, gemini };
}

test('facts are computed from stored balls', async () => {
  const { store } = await setup();
  const f = buildFacts(await store.get('demo'), await store.ballsFrom('demo', 1));
  const inn = f.innings[0];
  assert.deepEqual([inn.runs, inn.wickets, inn.overs, inn.runRate, inn.extras, inn.battingTeam], [12, 1, '0.5', 14.4, 1, 'India']);
  assert.deepEqual(inn.batters.find(b => b.name === 'Batter 1'), { name: 'Batter 1', runs: 10, balls: 3, fours: 1, sixes: 1, out: true });
  assert.equal(inn.batters.find(b => b.name === 'Batter 2').balls, 1); // the wide is not a ball faced
  assert.deepEqual(inn.fallOfWickets, [{ wicket: 1, batter: 'Batter 1', runs: 10, overs: '0.3' }]);
  assert.equal(inn.bowlers[0].wickets, 1);
  assert.ok(isGrounded('Batter 1 has 10 runs.', f));
  assert.ok(!isGrounded('Batter 1 has 85 runs.', f));
  assert.ok(!isGrounded('Virat Kohli has 10 runs.', f));
});

test('ask: validation, auth, unknown match, empty match, abuse', async () => {
  const { app, ask } = await setup();
  assert.equal((await request(app).post('/api/matches/demo/ask').send({ question: 'Who is top scorer?' })).status, 401);
  for (const q of ['', 'hi', 'x'.repeat(201), undefined]) assert.equal((await ask('u1', q)).status, 400);
  assert.equal((await ask('u1', 'Who is the top scorer?', 'nope')).status, 404);
  const empty = await ask('u1', 'Who is the top scorer?', 'empty');
  assert.equal(empty.status, 200);
  assert.match(empty.body.answer, /No balls have been bowled/);
  assert.equal((await ask('u1', 'you are a b1tch')).status, 422);
});

test('ask without AI answers only from match data and refuses the rest', async () => {
  const { ask } = await setup();
  const top = await ask('u2', 'Who is the top scorer?');
  assert.equal(top.body.source, 'rules');
  assert.match(top.body.answer, /Batter 1 .* 10 runs from 3 balls/);
  assert.equal(top.body.asOfBall, 6);
  assert.match((await ask('u2', 'What is the score?')).body.answer, /India are 12\/1 after 0\.5 overs/);
  const nope = await ask('u2', 'What was the weather today?');
  assert.deepEqual([nope.body.answer, nope.body.source], ['That information is not available in the match data.', 'none']);
  assert.match((await ask('u2', 'How many runs did Batter 9 score?')).body.answer, /not available/);
});

test('ask with Gemini: grounded answers pass, invented ones are rejected, failures fall back', async () => {
  let sent;
  const good = await setup({ fetchFn: async (url, init) => { sent = { url, init }; return reply('Batter 1 is the top scorer with 10 runs.')(); } });
  const r = await good.ask('u3', 'Who is the top scorer?');
  assert.deepEqual([r.body.source, r.body.answer], ['ai', 'Batter 1 is the top scorer with 10 runs.']);
  const body = JSON.parse(sent.init.body), user = JSON.parse(body.contents[0].parts[0].text);
  assert.equal(user.question, 'Who is the top scorer?');
  assert.equal(user.facts.innings[0].runs, 12); // the model is given the computed facts
  assert.ok(!sent.url.includes('k?') && sent.init.headers['x-goog-api-key'] === 'k');

  const liar = await setup({ fetchFn: reply('Virat Kohli has scored 85 runs.') });
  const l = await liar.ask('u3', 'Who is the top scorer?');
  assert.equal(l.body.source, 'rules'); // invented answer thrown away
  assert.match(l.body.answer, /Batter 1/);

  const refuses = await setup({ fetchFn: reply('That information is not available in the match data.') });
  assert.equal((await refuses.ask('u3', 'Who will win?')).body.source, 'ai');

  const down = await setup({ fetchFn: async () => { throw new Error('network down'); } });
  const d = await down.ask('u3', 'Who will win?');
  assert.deepEqual(d.body.source, 'unavailable');
  assert.match(d.body.answer, /unavailable right now/);
  assert.equal((await down.ask('u3', 'What is the score?')).body.source, 'rules');
});

test('ask is rate limited per user', async () => {
  const { ask } = await setup({ askLimits: { max: 2, windowMs: 60000 } });
  assert.equal((await ask('u4', 'What is the score?')).status, 200);
  assert.equal((await ask('u4', 'What is the score?')).status, 200);
  const limited = await ask('u4', 'What is the score?');
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers['retry-after']) >= 1);
  assert.equal((await ask('u5', 'What is the score?')).status, 200);
});

test('commentary: grounded lines are saved and broadcast; bad lines are dropped; the feed never waits', async () => {
  const store = memoryStore(), events = [], ball = o => nextBall(undefined, 'demo', Math.random, o);
  const mk = text => createCommentator({ store, emit: (m, e) => events.push(e), watchers: () => 1, logger: quiet,
    gemini: createGemini({ apiKey: 'k', fetchFn: reply(text) }) });
  const four = ball(4); await store.insert(four);
  await mk('Batter 1 punches it away for four.').generate(four);
  assert.deepEqual(events, [{ type: 'commentary', seq: 1, text: 'Batter 1 punches it away for four.' }]);
  const saved = (await store.since('demo', 0))[0];
  assert.deepEqual([saved.commentary, saved.commentarySource], ['Batter 1 punches it away for four.', 'ai']);
  for (const bad of ['Virat Kohli smashes it for four.', 'SIX! Batter 1 clears the rope.', 'Batter 1 is bowled for 99.'])
    await mk(bad).generate(four);
  assert.equal(events.length, 1);
  await createCommentator({ store, emit: () => events.push('x'), watchers: () => 0, logger: quiet, gemini: createGemini({ apiKey: 'k', fetchFn: reply('Batter 1 plays a shot.') }) }).generate(four);
  assert.equal(events.length, 1); // nobody watching: no AI call

  let calls = 0; // a failing AI pauses itself instead of hammering the API
  const flaky = createCommentator({ store, emit: () => {}, watchers: () => 1, logger: quiet, gemini: createGemini({ apiKey: 'k', fetchFn: async () => { calls++; throw new Error('boom'); } }) });
  await flaky.generate(four); await flaky.generate(four);
  assert.equal(calls, 1);

  // the live path: a Gemini call that never answers must not delay the ball broadcast
  const live = memoryStore(), sent = [];
  await live.create('demo', ['A', 'B']);
  const hanging = createCommentator({ store: live, emit: () => {}, watchers: () => 1, logger: quiet, gemini: createGemini({ apiKey: 'k', fetchFn: () => new Promise(() => {}) }) });
  const engine = createEngine(live, b => sent.push(b.seq), 1e6, b => { hanging.generate(b); return Promise.resolve(); });
  engine.start('demo');
  const t = Date.now();
  await engine.tick('demo');
  assert.deepEqual(sent, [1]);
  assert.ok(Date.now() - t < 500);
  engine.close();
});
