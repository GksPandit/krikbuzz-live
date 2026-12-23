import mongoose from 'mongoose';
const schema = new mongoose.Schema({
  userId: { type: String, required: true }, username: { type: String, required: true },
  matchId: { type: String, required: true }, innings: { type: Number, required: true },
  over: { type: Number, required: true }, bucket: { type: String, enum: ['0-5', '6-10', '11+'], required: true },
  points: { type: Number, default: null }, scoredAt: { type: Date, default: null },
}, { timestamps: true });
// one prediction per fan per over, enforced by the database
schema.index({ userId: 1, matchId: 1, innings: 1, over: 1 }, { unique: true });
schema.index({ matchId: 1, innings: 1, over: 1 });
export const Prediction = mongoose.model('Prediction', schema);
