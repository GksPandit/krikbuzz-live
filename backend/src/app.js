import express from 'express';
import cors from 'cors';
import { authRoutes } from './routes/auth.js';
import { adminRoutes } from './routes/admin.js';
import { errorHandler } from './middleware/errors.js';

export function createApp({ users, secret, origin }) {
  const app = express();
  app.use(cors({ origin }), express.json({ limit: '10kb' }));
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  app.use('/api/auth', authRoutes(users, secret));
  app.use('/api/admin', adminRoutes(users, secret));
  app.use(errorHandler);
  return app;
}
