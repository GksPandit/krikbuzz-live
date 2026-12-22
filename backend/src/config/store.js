import { Match } from '../models/Match.js';
import { BallEvent } from '../models/BallEvent.js';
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
  insert: b => BallEvent.create(b),
  since: (id, seq) => BallEvent.find({ matchId: id, seq: { $gt: seq } }, hide).sort({ seq: 1 }).lean(),
  last: id => BallEvent.findOne({ matchId: id }, hide).sort({ seq: -1 }).lean(),
};
