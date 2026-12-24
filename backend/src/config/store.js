import { Match } from '../models/Match.js';
import { BallEvent } from '../models/BallEvent.js';
import { Prediction } from '../models/Prediction.js';
import { ChatMessage } from '../models/ChatMessage.js';
const hide = { _id: 0 };
export const mongoStore = {
  list: () => Match.find().lean(),
  get: id => Match.findById(String(id)).lean(),
  create: (id, teams) => Match.create({ _id: id, teams }),
  setStatus: (id, status) => Match.updateOne({ _id: id }, { status }),
  claim: async (id, owner) => (await Match.updateOne(
    { _id: id, status: 'live', $or: [{ owner }, { leaseUntil: { $not: { $gt: new Date() } } }] },
    { owner, leaseUntil: new Date(Date.now() + 10000) })).matchedCount === 1,
  saveState: (id, b) => Match.updateOne({ _id: id }, { innings: b.innings, [`scorecard.${b.innings}`]: b.score }),
  addChat: async m => (await ChatMessage.create(m)).toObject(),
  chatHistory: async (matchId, limit) => (await ChatMessage.find({ matchId, deleted: false }).sort({ createdAt: -1 }).limit(limit).lean()).reverse(),
  deleteChat: async (matchId, id) => (await ChatMessage.updateOne({ _id: id, matchId, deleted: false }, { deleted: true }).catch(() => ({ modifiedCount: 0 }))).modifiedCount === 1,
  ballsFrom: (id, innings) => BallEvent.find({ matchId: id, innings: { $gte: innings } }, { _id: 0, state: 0 }).sort({ seq: 1 }).lean(),
  setCommentary: (id, seq, text) => BallEvent.updateOne({ matchId: id, seq }, { commentary: text, commentarySource: 'ai' }),
  hasBall: async (id, innings, over) => !!(await BallEvent.exists({ matchId: id, innings, over })),
  overStats: async (id, innings, over) => {
    const [r] = await BallEvent.aggregate([{ $match: { matchId: id, innings, over } }, { $group: { _id: null, runs: { $sum: '$runs' } } }]);
    return { runs: r?.runs ?? 0 };
  },
  createPrediction: p => Prediction.create(p),
  deletePrediction: id => Prediction.deleteOne({ _id: id }),
  pending: (matchId, innings, over) => Prediction.find({ matchId, innings, over, scoredAt: null }).lean(),
  markScored: async (id, points) => (await Prediction.updateOne({ _id: id, scoredAt: null }, { points, scoredAt: new Date() })).modifiedCount === 1,
  mine: (userId, matchId) => Prediction.find({ userId, matchId }, { _id: 0, innings: 1, over: 1, bucket: 1, points: 1 }).sort({ innings: -1, over: -1 }).limit(20).lean(),
  leaderboard: matchId => Prediction.aggregate([
    { $match: { matchId, scoredAt: { $ne: null } } },
    { $group: { _id: '$userId', username: { $last: '$username' }, points: { $sum: '$points' }, correct: { $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] } }, total: { $sum: 1 } } },
    { $sort: { points: -1, correct: -1, username: 1 } }, { $limit: 100 },
    { $project: { _id: 0, username: 1, points: 1, correct: 1, total: 1 } }]),
  insert: b => BallEvent.create(b),
  since: (id, seq) => BallEvent.find({ matchId: id, seq: { $gt: seq } }, hide).sort({ seq: 1 }).lean(),
  last: id => BallEvent.findOne({ matchId: id }, hide).sort({ seq: -1 }).lean(),
};
