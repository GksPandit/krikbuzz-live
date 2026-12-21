import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { requireAuth, requireRole } from '../src/middleware/auth.js';

// In-memory stand-in: these tests do not exercise MongoDB.
const rows = [];
const users = {
  create: async d => { const u = { _id: String(rows.length + 1), ...d }; rows.push(u); return u; },
  findByEmail: async e => rows.find(u => u.email === e),
  findById: async id => rows.find(u => u._id === id),
};
const secret = 'x'.repeat(32);
const app = createApp({ users, secret });
const creds = { email: 'a@b.com', password: 'password123' };
const post = (path, body) => request(app).post(`/api/auth/${path}`).send(body);

test('auth contract and roles', async () => {
  const s = await post('signup', { ...creds, name: 'Asha', role: 'admin' });
  assert.equal(s.status, 201);
  assert.ok(s.body.token);
  assert.equal(s.body.user.role, 'fan');
  assert.equal(s.body.user.passwordHash, undefined);
  assert.notEqual(rows[0].passwordHash, creds.password);
  assert.equal((await post('signup', { ...creds, name: 'Asha' })).status, 409);
  assert.equal((await post('signup', { email: 'bad' })).status, 400);
  assert.equal((await post('login', { ...creds, password: 'wrongpass' })).status, 401);
  const l = await post('login', creds);
  assert.equal(l.status, 200);
  const auth = `Bearer ${l.body.token}`;
  assert.equal((await request(app).get('/api/auth/me').set('Authorization', auth)).status, 200);
  assert.equal((await request(app).get('/api/auth/me')).status, 401);
  assert.equal((await request(app).get('/api/auth/me').set('Authorization', 'Bearer junk')).status, 401);

  const guarded = express().get('/x', requireAuth(users, secret), requireRole('admin'), (q, r) => r.end());
  assert.equal((await request(guarded).get('/x').set('Authorization', auth)).status, 403);
  rows[0].role = 'admin';
  assert.equal((await request(guarded).get('/x').set('Authorization', auth)).status, 200);
});
