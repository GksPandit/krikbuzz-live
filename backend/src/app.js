import express from 'express';
import cors from 'cors';
import { authRoutes } from './routes/auth.js';
import { adminRoutes } from './routes/admin.js';
import { matchRoutes } from './routes/matches.js';
import { chatRoutes } from './routes/chat.js';
import { createModerator } from './services/moderation.js';
import { errorHandler } from './middleware/errors.js';

export function createApp({ users, secret, origin, store, engine, emit = () => {}, moderator = createModerator({}), chatLimits }) {
  const app = express();
  app.use(cors({ origin }), express.json({ limit: '10kb' }));
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  app.use('/api/auth', authRoutes(users, secret));
  app.use('/api/admin', adminRoutes(users, secret));
  if (engine) {
    app.use('/api/matches', matchRoutes({ store, engine, users, secret }));
    app.use('/api/matches', chatRoutes({ store, users, secret, emit, moderator, limits: chatLimits }));
  }
  app.use(errorHandler);
  return app;
}
