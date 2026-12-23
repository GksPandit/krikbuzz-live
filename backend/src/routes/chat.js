import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';

const text = z.string().transform(t => t.replace(/[\u0000-\u001f\u007f\u200b-\u200f]/g, ' ').replace(/\s+/g, ' ').trim())
  .pipe(z.string().min(1).max(300));
const chatBody = z.object({ text });
const muteBody = z.object({ userId: z.string().min(1).max(40), minutes: z.number().int().min(0).max(1440) });
const view = m => ({ id: String(m._id), userId: m.userId, username: m.username, text: m.text, createdAt: m.createdAt });

export function chatRoutes({ store, users, secret, emit, moderator, limits = {} }) {
  const { max = 5, windowMs = 10000, duplicateMs = 30000 } = limits;
  const sent = new Map(); // userId -> [{ t, key }] (per server process)
  const router = Router(), auth = requireAuth(users, secret), admin = [auth, requireRole('admin')];
  const matchExists = async (req, res, next) =>
    (await store.get(req.params.id)) ? next() : res.status(404).json({ error: 'Match not found' });

  router.post('/:id/chat', auth, matchExists, async (req, res) => {
    const parsed = chatBody.safeParse(req.body ?? {});
    if (!parsed.success) return res.status(400).json({ error: 'text is required and must be 1-300 characters' });
    const uid = String(req.user._id), now = Date.now(), body = parsed.data.text;
    const until = req.user.mutedUntil ? new Date(req.user.mutedUntil) : null;
    if (until && until > now) return res.status(403).json({ error: `You are muted until ${until.toISOString()}`, mutedUntil: until });

    if (sent.size > 10000) sent.clear();
    const recent = (sent.get(uid) ?? []).filter(s => now - s.t < Math.max(windowMs, duplicateMs));
    const inWindow = recent.filter(s => now - s.t < windowMs);
    if (inWindow.length >= max) { // cooldown: wait until the oldest message leaves the window
      const wait = Math.ceil((inWindow[0].t + windowMs - now) / 1000);
      res.set('Retry-After', String(wait));
      return res.status(429).json({ error: `Too many messages. Try again in ${wait}s`, retryAfter: wait });
    }
    const key = body.toLowerCase();
    const duplicate = duplicateMs > 0 && recent.some(s => s.key === key && now - s.t < duplicateMs);
    const entry = { t: now, key };
    sent.set(uid, [...recent, entry]); // every attempt counts, so spammers cannot hammer the AI
    if (duplicate) return res.status(409).json({ error: 'You already sent that message. Please do not repeat yourself.' });

    const verdict = await moderator.check(body);
    if (!verdict.allowed) {
      entry.key = null; // a blocked message is not a "sent" message
      return res.status(422).json({ error: `Message blocked: it contains ${verdict.reason}. Please keep the chat respectful.`, reason: verdict.reason });
    }
    const message = view(await store.addChat({ matchId: req.params.id, userId: uid, username: req.user.name, text: body }));
    emit(req.params.id, { type: 'chat', ...message });
    res.status(201).json({ message });
  });

  router.get('/:id/chat', matchExists, async (req, res) => {
    const n = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);
    res.json({ messages: (await store.chatHistory(req.params.id, n)).map(view) });
  });

  router.delete('/:id/chat/:messageId', ...admin, matchExists, async (req, res) => {
    const { id, messageId } = req.params;
    if (!(await store.deleteChat(id, messageId))) return res.status(404).json({ error: 'Message not found' });
    emit(id, { type: 'chat_deleted', id: messageId });
    res.json({ id: messageId, deleted: true });
  });

  router.post('/:id/chat/mute', ...admin, matchExists, async (req, res) => {
    const p = muteBody.safeParse(req.body ?? {});
    if (!p.success) return res.status(400).json({ error: 'userId and minutes (0-1440) are required' });
    let target;
    try { target = await users.findById(p.data.userId); } catch { /* malformed id */ }
    if (!target) return res.status(404).json({ error: 'User not found' });
    if (target.role === 'admin') return res.status(403).json({ error: 'Admins cannot be muted' });
    const mutedUntil = p.data.minutes ? new Date(Date.now() + p.data.minutes * 60000) : null;
    await users.setMute(String(target._id), mutedUntil);
    emit(req.params.id, { type: 'chat_muted', userId: String(target._id), username: target.name, until: mutedUntil });
    res.json({ userId: String(target._id), mutedUntil });
  });
  return router;
}
