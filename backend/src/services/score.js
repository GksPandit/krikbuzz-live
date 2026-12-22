const OUTCOMES = [[0,30],[1,32],[2,10],[3,1],[4,12],[6,6],['W',5],['wd',3],['nb',1]];
const fresh = (innings, target = null) => ({ innings, target, runs: 0, wickets: 0, legal: 0, striker: 1, nonStriker: 2 });
const chased = s => s.target !== null && s.runs >= s.target;
export const inningsOver = s => s.wickets === 10 || s.legal === 120 || chased(s);

function pick(rnd) {
  let r = rnd() * 100;
  for (const [o, w] of OUTCOMES) if ((r -= w) < 0) return o;
  return 0;
}
// The previous ball alone is enough to resume after a restart.
export function nextBall(prev, matchId, rnd = Math.random, forced) {
  let s = prev?.state ?? fresh(1);
  if (inningsOver(s)) s = fresh(s.innings + 1, s.innings % 2 ? s.runs + 1 : null);
  s = { ...s };
  const o = forced ?? pick(rnd);
  const extra = o === 'wd' || o === 'nb' ? o : null;
  const wicket = o === 'W';
  const runs = extra ? 1 : wicket ? 0 : o;
  const over = Math.floor(s.legal / 6);
  const ball = { matchId, seq: (prev?.seq ?? 0) + 1, innings: s.innings, over, ball: (s.legal % 6) + 1,
    runs, batterRuns: extra ? 0 : runs, extra, wicket, striker: `Batter ${s.striker}`,
    nonStriker: `Batter ${s.nonStriker}`, bowler: `Bowler ${(over % 5) + 1}`, ts: Date.now() };
  const swap = () => { [s.striker, s.nonStriker] = [s.nonStriker, s.striker]; };
  s.runs += runs;
  if (!extra) s.legal++;
  if (wicket) { s.wickets++; s.striker = Math.min(s.wickets + 2, 11); }
  if (!extra && runs % 2) swap();
  if (!extra && s.legal % 6 === 0) swap();
  ball.score = { runs: s.runs, wickets: s.wickets, overs: `${Math.floor(s.legal / 6)}.${s.legal % 6}`,
    runRate: s.legal ? +(s.runs * 6 / s.legal).toFixed(2) : 0, target: s.target };
  ball.commentary = `${ball.bowler} to ${ball.striker}: ` +
    (wicket ? 'OUT!' : extra === 'wd' ? 'wide' : extra ? 'no ball' : `${runs} run(s)`);
  ball.state = s;
  return ball;
}
