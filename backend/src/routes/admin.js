import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { publicUser } from '../controllers/auth.js';

export function adminRoutes(users, secret) {
  const router = Router();
  router.use(requireAuth(users, secret), requireRole('admin'));
  router.get('/me', (req, res) => res.json({ user: publicUser(req.user) }));
  return router;
}
