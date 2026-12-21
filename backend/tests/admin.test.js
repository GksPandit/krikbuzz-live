import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';

const rows = [];
const users = {
  create: async d => { const u = { _id: String(rows.length + 1), ...d }; rows.push(u); return u; },
  findByEmail: async e => rows.find(u => u.email === e),
  findById: async id => rows.find(u => u._id === id),
};
const app = createApp({ users, secret: 'x'.repeat(32) });
const get = token => {
  const r = request(app).get('/api/admin/me');
  return token ? r.set('Authorization', `Bearer ${token}`) : r;
};

test('admin API: 401 without login, 403 for fan, 200 for admin', async () => {
  const s = await request(app).post('/api/auth/signup')
    .send({ email: 'f@b.com', password: 'password123', name: 'Fan', role: 'admin' });
  assert.equal(s.body.user.role, 'fan');
  assert.equal((await get()).status, 401);
  assert.equal((await get('junk')).status, 401);
  assert.equal((await get(s.body.token)).status, 403);
  rows[0].role = 'admin';
  const ok = await get(s.body.token);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.user.role, 'admin');
  assert.equal(ok.body.user.passwordHash, undefined);
});
