import mongoose from 'mongoose';
const schema = new mongoose.Schema({
  matchId: { type: String, required: true }, seq: { type: Number, required: true },
  innings: Number, over: Number, ball: Number, runs: Number, batterRuns: Number, extra: String,
  wicket: Boolean, striker: String, nonStriker: String, bowler: String, ts: Number,
  commentary: String, score: Object, state: Object,
}, { versionKey: false });
schema.index({ matchId: 1, seq: 1 }, { unique: true });
export const BallEvent = mongoose.model('BallEvent', schema);
