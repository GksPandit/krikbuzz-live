export function memoryStore() {
  const matches = new Map(), balls = [], preds = [], chat = [];
  const same = (p, m, i, o) => p.matchId === m && p.innings === i && p.over === o;
  return {
    list: async () => [...matches.values()], get: async id => matches.get(id),
    create: async (id, teams) => matches.set(id, { _id: id, teams, status: 'live' }),
    setStatus: async () => {}, claim: async () => true, saveState: async () => {},
    insert: async b => { balls.push(b); }, last: async id => balls.filter(b => b.matchId === id).at(-1),
    since: async (id, s) => balls.filter(b => b.matchId === id && b.seq > s),
    hasBall: async (id, i, o) => balls.some(b => same(b, id, i, o)),
    overStats: async (id, i, o) => ({ runs: balls.filter(b => same(b, id, i, o)).reduce((n, b) => n + b.runs, 0) }),
    createPrediction: async p => {
      if (preds.some(x => x.userId === p.userId && same(x, p.matchId, p.innings, p.over))) throw Object.assign(new Error('dup'), { code: 11000 });
      const row = { _id: String(preds.length + 1), points: null, scoredAt: null, ...p }; preds.push(row); return row;
    },
    deletePrediction: async id => { preds.splice(preds.findIndex(p => p._id === id), 1); },
    pending: async (m, i, o) => preds.filter(p => same(p, m, i, o) && !p.scoredAt),
    markScored: async (id, points) => { const p = preds.find(x => x._id === id); if (p.scoredAt) return false; Object.assign(p, { points, scoredAt: new Date() }); return true; },
    mine: async (u, m) => preds.filter(p => p.userId === u && p.matchId === m),
    addChat: async m => { const row = { _id: String(chat.length + 1), createdAt: new Date(), deleted: false, ...m }; chat.push(row); return row; },
    chatHistory: async (m, n) => chat.filter(c => c.matchId === m && !c.deleted).slice(-n),
    deleteChat: async (m, id) => { const c = chat.find(x => x._id === id && x.matchId === m && !x.deleted); if (c) c.deleted = true; return !!c; },
    ballsFrom: async (id, inn) => balls.filter(b => b.matchId === id && b.innings >= inn),
    setCommentary: async (m, seq, text) => { const b = balls.find(x => x.matchId === m && x.seq === seq); if (b) Object.assign(b, { commentary: text, commentarySource: 'ai' }); },
    leaderboard: async m => {
      const by = {};
      for (const p of preds.filter(x => x.matchId === m && x.scoredAt)) {
        const r = by[p.userId] ??= { username: p.username, points: 0, correct: 0, total: 0 };
        r.points += p.points; r.correct += p.points === 10 ? 1 : 0; r.total++;
      }
      return Object.values(by).sort((a, b) => b.points - a.points || b.correct - a.correct || a.username.localeCompare(b.username));
    },
  };
}
