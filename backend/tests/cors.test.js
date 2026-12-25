import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import WebSocket from 'ws';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createHub } from '../src/services/hub.js';
import { createOriginPolicy } from '../src/config/origins.js';
import { memoryStore } from './memoryStore.js';

const VERCEL = 'https://krikbuzz-live-seven-delta.vercel.app';
const policy = createOriginPolicy(`${VERCEL}/, ${VERCEL}/login , not a url`, () => {});
const app = createApp({ users: {}, secret: 'x'.repeat(32), origin: policy });

test('origin policy: exact Vercel origin plus localhost, normalised, no wildcard', () => {
  assert.deepEqual(policy.list, [VERCEL, 'http://localhost:5173', 'http://127.0.0.1:5173']);
  assert.ok(policy.allowed(VERCEL) && policy.allowed(VERCEL.toUpperCase()) && policy.allowed('http://localhost:5173') && policy.allowed(undefined));
  for (const bad of ['https://evil.example', `${VERCEL}.evil.example`, 'https://other.vercel.app', 'null', 'http://localhost:3000']) assert.equal(policy.allowed(bad), false, bad);
  assert.equal(createOriginPolicy('', () => {}).configuredCount, 0); // unset in production: localhost only
});

test('Express CORS echoes only an allowed origin and never *', async () => {
  for (const origin of [VERCEL, 'http://localhost:5173']) {
    const r = await request(app).get('/api/health').set('Origin', origin);
    assert.equal(r.status, 200);
    assert.equal(r.headers['access-control-allow-origin'], origin);
    assert.match(r.headers.vary, /Origin/);
    assert.equal(r.headers['access-control-allow-credentials'], undefined); // Bearer tokens, no cookies
  }
  const evil = await request(app).get('/api/health').set('Origin', 'https://evil.example');
  assert.equal(evil.headers['access-control-allow-origin'], undefined);
  assert.equal((await request(app).get('/api/health')).status, 200); // no Origin header (curl, load tests)
});

test('preflight (OPTIONS) is answered for the Vercel origin only', async () => {
  const pre = origin => request(app).options('/api/auth/login').set('Origin', origin)
    .set('Access-Control-Request-Method', 'POST').set('Access-Control-Request-Headers', 'authorization,content-type');
  const ok = await pre(VERCEL);
  assert.equal(ok.status, 204);
  assert.equal(ok.headers['access-control-allow-origin'], VERCEL);
  assert.match(ok.headers['access-control-allow-headers'], /authorization/i);
  assert.match(ok.headers['access-control-allow-methods'], /POST/);
  assert.equal((await pre('https://evil.example')).headers['access-control-allow-origin'], undefined);
});

test('WebSocket upgrade uses the same allow-list', async () => {
  const store = memoryStore(), hub = createHub(store);
  await store.create('demo', ['A', 'B']);
  const server = createServer(createApp({ users: {}, secret: 'x'.repeat(32), origin: policy }));
  hub.attach(server, policy);
  await new Promise(r => server.listen(0, r));
  const url = `ws://localhost:${server.address().port}/ws?matchId=demo`;
  const connect = origin => new Promise(resolve => {
    const ws = new WebSocket(url, origin ? { origin } : {});
    ws.on('open', () => { ws.close(); resolve('open'); });
    ws.on('error', e => resolve(e.message));
  });
  assert.equal(await connect(VERCEL), 'open');
  assert.equal(await connect('http://localhost:5173'), 'open');
  assert.equal(await connect(), 'open'); // scripts and load tests send no Origin
  assert.match(await connect('https://evil.example'), /403/);
  server.close();
});
