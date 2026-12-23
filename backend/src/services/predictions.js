import { inningsOver } from './score.js';

export const BUCKETS = ['0-5', '6-10', '11+'];
export const EXACT_POINTS = 10;
export const ADJACENT_POINTS = 3; // unverified: the problem statement screenshot is blurry
export const bucketOf = runs => (runs <= 5 ? '0-5' : runs <= 10 ? '6-10' : '11+');
export function pointsFor(bucket, runs) {
  const gap = Math.abs(BUCKETS.indexOf(bucket) - BUCKETS.indexOf(bucketOf(runs)));
  return gap === 0 ? EXACT_POINTS : gap === 1 ? ADJACENT_POINTS : 0;
}

// The only over fans may predict: the next one that has not started.
export function openOver(last) {
  if (!last) return { innings: 1, over: 0 };
  if (inningsOver(last.state)) return { innings: last.innings + 1, over: 0 };
  return { innings: last.innings, over: last.over + 1 };
}

// Safe to run any number of times: only unscored predictions are updated.
export async function settleOver(store, matchId, innings, over) {
  const { runs } = await store.overStats(matchId, innings, over);
  for (const p of await store.pending(matchId, innings, over))
    await store.markScored(p._id, pointsFor(p.bucket, runs));
}
export async function afterBall(store, b) {
  const overEnded = !b.extra && b.score.overs.endsWith('.0');
  if (overEnded || inningsOver(b.state)) await settleOver(store, b.matchId, b.innings, b.over);
}
