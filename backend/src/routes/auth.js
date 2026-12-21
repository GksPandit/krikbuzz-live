import { Router } from 'express';
import { authController } from '../controllers/auth.js';
import { requireAuth } from '../middleware/auth.js';
import { signupSchema, loginSchema } from '../validators/auth.js';

const validate = schema => (req, res, next) => {
  const r = schema.safeParse(req.body);
  if (!r.success) return res.status(400).json({ error: r.error.issues.map(i => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ') });
  req.body = r.data;
  next();
};
export function authRoutes(users, secret) {
  const c = authController(users, secret), router = Router();
  router.post('/signup', validate(signupSchema), c.signup);
  router.post('/login', validate(loginSchema), c.login);
  router.get('/me', requireAuth(users, secret), c.me);
  return router;
}
