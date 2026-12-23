import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { createEngine } from '../src/services/engine.js';
import { nextBall } from '../src/services/score.js';
import { afterBall, pointsFor } from '../src/services/predictions.js';
import { memoryStore } from './memoryStore.js';

test('point calculation', () => {
  assert.deepEqual([pointsFor('6-10', 8), pointsFor('0-5', 8), pointsFor('11+', 8), pointsFor('11+', 3)], [10, 3, 3, 0]);
  assert.deepEqual([pointsFor('0-5', 5), pointsFor('6-10', 11), pointsFor('11+', 11)], [10, 3, 10]);
});

test('locking, duplicates, scoring and ranking', async () => {
  const store = memoryStore(), secret = 'x'.repeat(32);
  await store.create('demo', ['A', 'B']);
  const users = { findById: async id => ({ _id: id, name: `User ${id}`, role: 'fan' }) };
  const app = createApp({ users, secret, store, engine: createEngine(store, () => {}) });
  const bearer = id => `Bearer ${jwt.sign({}, secret, { subject: id })}`;
  const predict = (id, over, bucket) => request(app).post('/api/matches/demo/predictions').set('Authorization', bearer(id)).send({ innings: 1, over, bucket });
  let prev;
  const play = async o => { const b = nextBall(prev, 'demo', Math.random, o); await store.insert(b); prev = b; await afterBall(store, b); return b; };

  assert.equal((await request(app).post('/api/matches/demo/predictions').send({})).status, 401);
  assert.equal((await predict('u1', 0, '7-9')).status, 400);
  assert.equal((await predict('u1', 5, '0-5')).status, 409);
  assert.equal((await predict('u1', 0, '0-5')).status, 201);
  assert.equal((await predict('u1', 0, '0-5')).status, 409);
  assert.equal((await predict('u1', 0, '11+')).status, 409);
  assert.equal((await predict('u2', 0, '6-10')).status, 201);
  assert.equal((await predict('u3', 0, '11+')).status, 201);

  await play(0);
  assert.equal((await predict('u4', 0, '0-5')).status, 409); // over 0 has started: locked
  assert.equal((await predict('u2', 1, '0-5')).status, 201);
  let last;
  for (const o of [4, 4, 0, 0, 0]) last = await play(o); // over 0 totals 8 runs

  const board = async () => (await request(app).get('/api/matches/demo/leaderboard')).body.leaderboard;
  const view = rows => rows.map(r => [r.rank, r.username, r.points]);
  const expected = [[1, 'User u2', 10], [2, 'User u1', 3], [2, 'User u3', 3]];
  assert.deepEqual(view(await board()), expected);
  await afterBall(store, last); // processing the result again adds nothing
  assert.deepEqual(view(await board()), expected);
});
