import mongoose from 'mongoose';
import { User } from '../src/models/User.js';
await mongoose.connect(process.env.MONGODB_URI);
const r = await User.updateOne({ email: process.argv[2]?.toLowerCase() }, { role: 'admin' });
console.log(r.matchedCount ? 'Now an admin' : 'No such user');
await mongoose.disconnect();
