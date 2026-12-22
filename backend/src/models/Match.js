import mongoose from 'mongoose';
export const Match = mongoose.model('Match', new mongoose.Schema({
  _id: String, teams: [String],
  status: { type: String, enum: ['live', 'stopped', 'completed'], default: 'live' },
  innings: { type: Number, default: 1 }, scorecard: { type: Object, default: {} },
  owner: String, leaseUntil: Date,
}, { timestamps: true, minimize: false }));
