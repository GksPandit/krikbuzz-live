import dns from 'node:dns';
import mongoose from 'mongoose';
import { User } from '../src/models/User.js';

dns.setServers(['8.8.8.8', '1.1.1.1']); // same Atlas SRV lookup fix as server.js
const email = process.argv[2]?.trim().toLowerCase();
if (!email || !process.env.MONGODB_URI) {
  console.error('Need an email argument and MONGODB_URI in .env');
  process.exit(1);
}
await mongoose.connect(process.env.MONGODB_URI);
const r = await User.updateOne({ email }, { role: 'admin' });
console.log(r.matchedCount ? 'Now an admin' : 'No such user');
process.exitCode = r.matchedCount ? 0 : 1;
await mongoose.disconnect();
