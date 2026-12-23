import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import WebSocket from 'ws';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { createEngine } from '../src/services/engine.js';
import { createHub } from '../src/services/hub.js';
import { createModerator } from '../src/services/moderation.js';
import { memoryStore } from './memoryStore.js';

const secret = 'x'.repeat(32), wait = ms => new Promise(r => setTimeout(r, ms));
const bearer = id => `Bearer ${jwt.sign({}, secret, { subject: id })}`;
const send = (app, id, text, match = 'demo') => request(app).post(`/api/matches/${match}/chat`).set('Authorization', bearer(id)).send({ text });

async function setup(limits = { max: 3, windowMs: 10000, duplicateMs: 30000 }) {
  const store = memoryStore(), hub = createHub(store), mutes = new Map();
  const users = {
    findById: async id => ({ _id: id, name: `User ${id}`, role: id.startsWith('admin') ? 'admin' : 'fan', mutedUntil: mutes.get(id) ?? null }),
    setMute: async (id, until) => { mutes.set(id, until); },
  };
  const app = createApp({ users, secret, store, engine: createEngine(store, () => {}), emit: hub.broadcastEvent, moderator: createModerator({}), chatLimits: limits });
  const server = createServer(app);
  hub.attach(server);
  await store.create('demo', ['A', 'B']);
  await store.create('other', ['C', 'D']);
  await new Promise(r => server.listen(0, r));
  const open = (match, query = '&chat=1') => new Promise(resolve => {
    const c = { got: [], ws: new WebSocket(`ws://localhost:${server.address().port}/ws?matchId=${match}${query}`) };
    c.ws.on('message', m => c.got.push(JSON.parse(m)));
    c.ws.on('open', () => setTimeout(() => resolve(c), 100));
  });
  return { store, app, server, open };
}

test('chat: auth, validation, realtime in two tabs, match separation, history after refresh', async () => {
  const { app, server, open } = await setup();
  const [tab1, tab2, elsewhere, ballOnly] = await Promise.all([open('demo'), open('demo'), open('other'), open('demo', '')]);
  assert.equal((await request(app).post('/api/matches/demo/chat').send({ text: 'hi' })).status, 401);
  assert.equal((await send(app, 'u1', '   ')).status, 400);
  assert.equal((await send(app, 'u1', 'x'.repeat(301))).status, 400);
  assert.equal((await send(app, 'u1', 'hi', 'nope')).status, 404);
  const ok = await send(app, 'u1', 'What a shot!');
  assert.equal(ok.status, 201);
  assert.equal(ok.body.message.username, 'User u1');
  await wait(100);
  for (const t of [tab1, tab2]) assert.deepEqual(t.got.map(m => [m.type, m.text]), [['chat', 'What a shot!']]);
  assert.equal(elsewhere.got.length, 0);
  assert.equal(ballOnly.got.length, 0); // clients that did not ask for chat only ever get balls
  assert.deepEqual((await request(app).get('/api/matches/demo/chat')).body.messages.map(m => m.text), ['What a shot!']);
  assert.equal((await request(app).get('/api/matches/other/chat')).body.messages.length, 0);
  [tab1, tab2, elsewhere, ballOnly].forEach(c => c.ws.close());
  server.close();
});

test('spam and moderation: local filter, duplicates, rate limit, blocked messages are not stored', async () => {
  const { app, server } = await setup();
  const bad = ['you are a b1tch', 'visit www.freebets.com now', 'call 9876543210', 'I will kill you', 'aaaaaaaaaaaa'];
  for (const [i, t] of bad.entries()) {
    const r = await send(app, `b${i}`, t);
    assert.equal(r.status, 422, t);
    assert.ok(r.body.error && r.body.reason);
  }
  assert.equal((await send(app, 'b0', 'you are a b1tch')).status, 422); // retrying a blocked text is not a "duplicate"
  assert.equal((await send(app, 'd1', 'Great over')).status, 201);
  assert.equal((await send(app, 'd1', 'great   OVER')).status, 409);
  for (const t of ['one', 'two', 'three']) assert.equal((await send(app, 'r1', t)).status, 201);
  const limited = await send(app, 'r1', 'four');
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers['retry-after']) >= 1);
  const texts = (await request(app).get('/api/matches/demo/chat')).body.messages.map(m => m.text);
  assert.deepEqual(texts, ['Great over', 'one', 'two', 'three']);
  server.close();
});

test('Gemini moderation: verdicts, API key handling and fallback', async () => {
  const reply = obj => async () => ({ ok: true, json: async () => obj });
  const verdict = v => reply({ candidates: [{ content: { parts: [{ text: JSON.stringify(v) }] } }] });
  const ai = fetchFn => createModerator({ apiKey: 'test-key', fetchFn });
  assert.equal((await ai(verdict({ allowed: false, reason: 'hate' })).check('borderline')).allowed, false);
  assert.equal((await ai(verdict({ allowed: true, reason: 'ok' })).check('Kohli is class')).allowed, true);
  assert.equal((await ai(reply({ promptFeedback: { blockReason: 'SAFETY' } })).check('x')).allowed, false);
  assert.equal((await ai(async () => { throw new Error('network down'); }).check('Kohli is class')).allowed, true);
  assert.equal((await ai(reply({ candidates: [{ content: { parts: [{ text: 'nonsense' }] } }] })).check('fine')).allowed, true);
  assert.equal((await ai(async () => ({ ok: false, status: 503 })).check('you bitch')).allowed, false); // fallback still filters
  await ai(async (url, init) => {
    assert.ok(!url.includes('test-key'));
    assert.equal(init.headers['x-goog-api-key'], 'test-key');
    return verdict({ allowed: true, reason: 'ok' })();
  }).check('hello');
  let calls = 0;
  const spy = ai(async () => { calls++; return verdict({ allowed: true, reason: 'ok' })(); });
  assert.equal((await spy.check('you bitch')).allowed, false);
  assert.equal(calls, 0); // the local filter blocks first, with no API call
});

test('admin moderation: delete and mute are admin-only and broadcast', async () => {
  const { app, server, open } = await setup({ max: 10, windowMs: 10000, duplicateMs: 30000 });
  const tab = await open('demo');
  const m1 = (await send(app, 'fan1', 'First message')).body.message;
  const del = (who, id) => { const r = request(app).delete(`/api/matches/demo/chat/${id}`); return who ? r.set('Authorization', bearer(who)) : r; };
  const mute = (who, body) => { const r = request(app).post('/api/matches/demo/chat/mute'); return (who ? r.set('Authorization', bearer(who)) : r).send(body); };
  assert.equal((await del(null, m1.id)).status, 401);
  assert.equal((await del('fan2', m1.id)).status, 403);
  assert.equal((await mute('fan2', { userId: 'fan1', minutes: 5 })).status, 403);
  assert.equal((await del('admin1', m1.id)).status, 200);
  assert.equal((await del('admin1', m1.id)).status, 404);
  assert.deepEqual((await request(app).get('/api/matches/demo/chat')).body.messages, []);
  assert.equal((await mute('admin1', { userId: 'admin2', minutes: 5 })).status, 403);
  assert.equal((await mute('admin1', { userId: 'fan1', minutes: 5 })).status, 200);
  assert.equal((await send(app, 'fan1', 'Can anyone hear me')).status, 403);
  assert.equal((await mute('admin1', { userId: 'fan1', minutes: 0 })).status, 200);
  assert.equal((await send(app, 'fan1', 'Back again')).status, 201);
  await wait(100);
  assert.deepEqual(tab.got.map(m => m.type), ['chat', 'chat_deleted', 'chat_muted', 'chat_muted', 'chat']);
  tab.ws.close(); server.close();
});
