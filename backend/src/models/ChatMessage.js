import mongoose from 'mongoose';
const schema = new mongoose.Schema({
  matchId: { type: String, required: true }, userId: { type: String, required: true },
  username: { type: String, required: true }, text: { type: String, required: true, maxlength: 300 },
  deleted: { type: Boolean, default: false }, // admin deletes are soft, so the record is kept
}, { timestamps: { createdAt: true, updatedAt: false } });
schema.index({ matchId: 1, createdAt: -1 });
export const ChatMessage = mongoose.model('ChatMessage', schema);
