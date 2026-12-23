import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createModerator } from '../src/services/moderation.js';
import { loadEnv } from '../src/config/env.js';

const KEY = 'AIzaSyFAKEKEYFORTESTS1234567890abcdefg';
const logs = () => { const lines = []; return { lines, info: m => lines.push(m), warn: m => lines.push(m) }; };
const verdict = v => async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(v) }] } }] }) });

test('request: v1beta endpoint, key in header only, thinking set per model, no temperature', async () => {
  const seen = [];
  const fetchFn = async (url, init) => { seen.push({ url, init, body: JSON.parse(init.body) }); return verdict({ allowed: true, reason: 'ok' })(); };
  for (const model of ['gemini-3.5-flash-lite', 'gemini-2.5-flash'])
    await createModerator({ apiKey: KEY, model, fetchFn, logger: logs() }).check('Kohli is class');
  const [a, b] = seen;
  assert.equal(a.url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
  assert.ok(!a.url.includes(KEY));
  assert.equal(a.init.headers['x-goog-api-key'], KEY);
  assert.deepEqual(a.body.generationConfig.thinkingConfig, { thinkingLevel: 'MINIMAL' });
  assert.equal(a.body.generationConfig.temperature, undefined);
  assert.deepEqual(b.body.generationConfig.thinkingConfig, { thinkingBudget: 0 });
});

test('success is logged, without the message text', async () => {
  const log = logs();
  const r = await createModerator({ apiKey: KEY, fetchFn: verdict({ allowed: false, reason: 'abuse' }), logger: log }).check('secret text here');
  assert.deepEqual(r, { allowed: false, reason: 'abusive language' });
  const out = log.lines.join('\n');
  assert.match(out, /gemini ok .*allowed=false/);
  assert.ok(!out.includes('secret text') && !out.includes(KEY));
});

test('timeout uses the configured limit, is logged, and falls back to the basic filter', async () => {
  const log = logs();
  const hang = (url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)));
  const mod = createModerator({ apiKey: KEY, timeoutMs: 50, fetchFn: hang, logger: log });
  const keepAlive = setTimeout(() => {}, 5000); // AbortSignal.timeout does not keep the event loop running
  assert.deepEqual(await mod.check('Great over'), { allowed: true });   // fallback lets clean text through
  assert.equal((await mod.check('you bitch')).allowed, false);          // and still blocks abuse
  clearTimeout(keepAlive);
  const out = log.lines.join('\n');
  assert.match(out, /timeout after 50ms/);
  assert.ok(!out.includes(KEY));
});

test('API errors are logged safely, with a hint, and fall back', async () => {
  const log = logs();
  const failing = async () => ({ ok: false, status: 404, json: async () => ({ error: { status: 'NOT_FOUND', message: `models/x not found for key ${KEY}` } }) });
  const r = await createModerator({ apiKey: KEY, fetchFn: failing, logger: log }).check('Great over');
  assert.deepEqual(r, { allowed: true });
  const out = log.lines.join('\n');
  assert.match(out, /API error 404 NOT_FOUND \(model not found, check GEMINI_MODEL\)/);
  assert.ok(!out.includes(KEY), 'the API key must never be logged');
  const down = logs();
  await createModerator({ apiKey: KEY, fetchFn: async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } }); }, logger: down }).check('hello');
  assert.match(down.lines.join('\n'), /fetch failed \(ENOTFOUND\)/);
});

test('no key: basic filter only, and the timeout setting defaults to 15000 ms', () => {
  const log = logs();
  createModerator({ logger: log });
  assert.match(log.lines[0], /GEMINI_API_KEY not set/);
  const base = { MONGODB_URI: 'm', JWT_SECRET: 'x'.repeat(32) };
  assert.equal(loadEnv(base).geminiTimeoutMs, 15000);
  assert.equal(loadEnv({ ...base, GEMINI_TIMEOUT_MS: '20000' }).geminiTimeoutMs, 20000);
  assert.equal(loadEnv({ ...base, GEMINI_TIMEOUT_MS: 'abc' }).geminiTimeoutMs, 15000);
  assert.equal(loadEnv({ ...base, GEMINI_TIMEOUT_MS: '5' }).geminiTimeoutMs, 1000);
});
