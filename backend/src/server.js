import dns from 'node:dns';
import { createServer } from 'node:http';
import mongoose from 'mongoose';
import { loadEnv } from './config/env.js';
import { mongoStore } from './config/store.js';
import { User, userRepo } from './models/User.js';
import { Match } from './models/Match.js';
import { BallEvent } from './models/BallEvent.js';
import { Prediction } from './models/Prediction.js';
import { ChatMessage } from './models/ChatMessage.js';
import { afterBall } from './services/predictions.js';
import { createModerator } from './services/moderation.js';
import { createHub } from './services/hub.js';
import { createEngine } from './services/engine.js';
import { createGemini } from './services/gemini.js';
import { createCommentator } from './services/commentary.js';
import { createCricketApi } from './services/cricketApi.js';
import { createOriginPolicy } from './config/origins.js';
import { createApp } from './app.js';

dns.setServers(['8.8.8.8', '1.1.1.1']); // Atlas SRV lookup fix
const env = loadEnv();
await mongoose.connect(env.uri);
await Promise.all([User, Match, BallEvent, Prediction, ChatMessage].map(m => m.init())); // indexes first
const origins = createOriginPolicy(env.origin);
console.log(`[cors] allowed origins: ${origins.list.join(', ')}`);
if (!origins.configuredCount) console.warn('[cors] CLIENT_ORIGIN is not set: only localhost can call this API. Set it to your frontend URL.');
const hub = createHub(mongoStore);
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
console.log(!env.cricketKey ? '[cricket] CRICKET_API_KEY not set: real-world data is off, demo matches only'
  : GUID.test(env.cricketKey) ? '[cricket] provider key loaded'
  : '[cricket] CRICKET_API_KEY is set but is not in the expected GUID format: check for quotes, spaces or a partial copy');
const gemini = createGemini({ apiKey: env.geminiKey, model: env.geminiModel, timeoutMs: env.geminiTimeoutMs, thinking: env.geminiThinking });
const commentator = createCommentator({ store: mongoStore, emit: hub.broadcastEvent, gemini, watchers: hub.watchers, enabled: env.aiCommentary });
const engine = createEngine(mongoStore, hub.broadcast, 2500, ball => { commentator.generate(ball); return afterBall(mongoStore, ball); });
const moderator = createModerator({ apiKey: env.geminiKey, model: env.geminiModel, timeoutMs: env.geminiTimeoutMs, thinking: env.geminiThinking });
const server = createServer(createApp({ users: userRepo, secret: env.secret, origin: origins, store: mongoStore, engine, emit: hub.broadcastEvent, moderator, chatLimits: { max: env.chatMax }, gemini, askLimits: { max: env.askMax },
  cricketApi: createCricketApi({ apiKey: env.cricketKey, baseUrl: env.cricketBase, dailyBudget: env.cricketBudget, matchPages: env.cricketPages, seriesIds: env.cricketSeries }) }));
hub.attach(server, origins);
await engine.resume();
server.listen(env.port, () => console.log(`API on ${env.port}`));
