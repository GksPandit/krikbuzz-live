import express from 'express';
import cors from 'cors';
import { authRoutes } from './routes/auth.js';
import { adminRoutes } from './routes/admin.js';
import { matchRoutes } from './routes/matches.js';
import { chatRoutes } from './routes/chat.js';
import { askRoutes } from './routes/ask.js';
import { cricketRoutes, scorecardRoutes } from './routes/cricket.js';
import { createCricketApi } from './services/cricketApi.js';
import { createGemini } from './services/gemini.js';
import { createModerator } from './services/moderation.js';
import { createOriginPolicy } from './config/origins.js';
import { errorHandler } from './middleware/errors.js';

export function createApp({ users, secret, origin, store, engine, emit = () => {}, moderator = createModerator({}), chatLimits, gemini = createGemini({}), askLimits, cricketApi = createCricketApi({}) }) {
  const app = express();
  const policy = origin?.allowed ? origin : createOriginPolicy(origin);
  // Echoes only an allowed origin, never '*'. Bearer tokens are used, so no credentials mode is needed.
  // The cors middleware also answers OPTIONS preflights (204) before any route runs.
  app.use(cors({ origin: (o, cb) => cb(null, policy.allowed(o)), optionsSuccessStatus: 204, maxAge: 600 }), express.json({ limit: '10kb' }));
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  app.use('/api/auth', authRoutes(users, secret));
  app.use('/api/admin', adminRoutes(users, secret));
  if (engine) {
    app.use('/api/matches', matchRoutes({ store, engine, users, secret }));
    app.use('/api/matches', chatRoutes({ store, users, secret, emit, moderator, limits: chatLimits }));
    app.use('/api/matches', askRoutes({ store, users, secret, gemini, limits: askLimits }));
    app.use('/api/matches', scorecardRoutes({ store }));
    app.use('/api/cricket', cricketRoutes({ store, cricketApi }));
  }
  app.use(errorHandler);
  return app;
}
