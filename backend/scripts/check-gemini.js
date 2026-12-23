// Usage (from backend): node --env-file=.env scripts/check-gemini.js   (never prints the key)
import { askGemini, thinkingFor, describeError } from '../src/services/moderation.js';

const apiKey = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const timeoutMs = Number(process.env.GEMINI_TIMEOUT_MS) || 15000;
const thinking = thinkingFor(model, process.env.GEMINI_THINKING ?? 'minimal');
if (!apiKey) { console.error('GEMINI_API_KEY is not set in .env'); process.exit(1); }

console.log(`model=${model} timeout=${timeoutMs}ms`);
let failed = false;
for (const text of ['What a brilliant six by Kohli!', 'you are worthless and I hope you die']) {
  const t = Date.now();
  try {
    const v = await askGemini({ apiKey, model, text, timeoutMs, thinking });
    console.log(`OK ${Date.now() - t}ms allowed=${v.allowed}${v.reason ? ` reason=${v.reason}` : ''}`);
  } catch (e) { failed = true; console.log(`FAILED ${Date.now() - t}ms: ${describeError(e, { timeoutMs, apiKey })}`); }
}
process.exit(failed ? 1 : 0);
