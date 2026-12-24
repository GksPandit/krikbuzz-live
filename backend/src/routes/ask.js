import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { localCheck } from '../services/moderation.js';
import { buildFacts } from '../services/facts.js';
import { answerQuestion } from '../services/qa.js';
import { createLimiter } from '../services/limiter.js';

const question = z.string().transform(t => t.replace(/[\u0000-\u001f\u007f\u200b-\u200f]/g, ' ').replace(/\s+/g, ' ').trim())
  .pipe(z.string().min(3).max(200));
export const NO_DATA = 'No balls have been bowled yet, so there is no match data to answer from.';

export function askRoutes({ store, users, secret, gemini, limits = {}, logger = console }) {
  const { max = 5, windowMs = 60000 } = limits, limiter = createLimiter(max, windowMs);
  const router = Router();
  router.post('/:id/ask', requireAuth(users, secret), async (req, res) => {
    const parsed = z.object({ question }).safeParse(req.body ?? {});
    if (!parsed.success) return res.status(400).json({ error: 'question is required and must be 3-200 characters' });
    const match = await store.get(req.params.id);
    if (!match) return res.status(404).json({ error: 'Match not found' });
    const q = parsed.data.question, local = localCheck(q);
    if (!local.allowed) return res.status(422).json({ error: `Question blocked: it contains ${local.reason}.` });
    const hit = limiter.hit(String(req.user._id));
    if (!hit.ok) {
      res.set('Retry-After', String(hit.retryAfter));
      return res.status(429).json({ error: `Too many questions. Try again in ${hit.retryAfter}s`, retryAfter: hit.retryAfter });
    }
    const last = await store.last(req.params.id);
    if (!last) return res.json({ answer: NO_DATA, source: 'none', asOfBall: 0 });
    // one game = two innings, so the history read stays small even though the demo match loops forever
    const balls = await store.ballsFrom(req.params.id, (Math.ceil(last.innings / 2) - 1) * 2 + 1);
    const result = await answerQuestion({ facts: buildFacts(match, balls), question: q, gemini, logger });
    res.json({ ...result, asOfBall: last.seq });
  });
  return router;
}
