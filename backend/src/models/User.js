import mongoose from 'mongoose';
const schema = new mongoose.Schema({
  name: { type: String, required: true, maxlength: 50 },
  email: { type: String, required: true, unique: true, lowercase: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['fan', 'admin'], default: 'fan' },
  mutedUntil: { type: Date, default: null },
}, { timestamps: true });
export const User = mongoose.model('User', schema);
export const userRepo = {
  create: data => User.create(data),
  findByEmail: email => User.findOne({ email }),
  findById: id => User.findById(id),
  setMute: (id, until) => User.updateOne({ _id: id }, { mutedUntil: until }),
};
