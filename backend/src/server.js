import dns from 'node:dns';
dns.setServers(['8.8.8.8', '1.1.1.1']);

import mongoose from 'mongoose';
import { loadEnv } from './config/env.js';
import { User, userRepo } from './models/User.js';
import { createApp } from './app.js';

const env = loadEnv();
await mongoose.connect(env.uri);
await User.init(); // make sure the unique email index exists
createApp({ users: userRepo, secret: env.secret, origin: env.origin })
  .listen(env.port, () => console.log(`API on ${env.port}`));
