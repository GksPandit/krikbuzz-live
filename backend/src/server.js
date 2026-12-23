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
import { createApp } from './app.js';

dns.setServers(['8.8.8.8', '1.1.1.1']); // Atlas SRV lookup fix
const env = loadEnv();
await mongoose.connect(env.uri);
await Promise.all([User, Match, BallEvent, Prediction, ChatMessage].map(m => m.init())); // indexes first
const hub = createHub(mongoStore);
const engine = createEngine(mongoStore, hub.broadcast, 2500, ball => afterBall(mongoStore, ball));
const moderator = createModerator({ apiKey: env.geminiKey, model: env.geminiModel, timeoutMs: env.geminiTimeoutMs, thinking: env.geminiThinking });
const server = createServer(createApp({ users: userRepo, secret: env.secret, origin: env.origin, store: mongoStore, engine, emit: hub.broadcastEvent, moderator, chatLimits: { max: env.chatMax } }));
hub.attach(server);
await engine.resume();
server.listen(env.port, () => console.log(`API on ${env.port}`));
