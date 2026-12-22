import dns from 'node:dns';
import { createServer } from 'node:http';
import mongoose from 'mongoose';
import { loadEnv } from './config/env.js';
import { mongoStore } from './config/store.js';
import { User, userRepo } from './models/User.js';
import { Match } from './models/Match.js';
import { BallEvent } from './models/BallEvent.js';
import { createHub } from './services/hub.js';
import { createEngine } from './services/engine.js';
import { createApp } from './app.js';

dns.setServers(['8.8.8.8', '1.1.1.1']); // Atlas SRV lookup fix
const env = loadEnv();
await mongoose.connect(env.uri);
await Promise.all([User, Match, BallEvent].map(m => m.init())); // indexes first
const hub = createHub(mongoStore);
const engine = createEngine(mongoStore, hub.broadcast);
const server = createServer(createApp({ users: userRepo, secret: env.secret, origin: env.origin, store: mongoStore, engine }));
hub.attach(server);
await engine.resume();
server.listen(env.port, () => console.log(`API on ${env.port}`));
