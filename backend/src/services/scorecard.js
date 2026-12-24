// Full scorecard computed only from stored ball events.
const r2 = n => Math.round(n * 100) / 100;
const oversOf = legal => `${Math.floor(legal / 6)}.${legal % 6}`;

export function describeResult(first, second) {
  if (!first || !second || !second.completed) return null;
  if (second.runs > first.runs) { const w = 10 - second.wickets; return `${second.battingTeam} won by ${w} wicket${w === 1 ? '' : 's'}`; }
  if (second.runs === first.runs) return 'Match tied';
  const r = first.runs - second.runs;
  return `${first.battingTeam} won by ${r} run${r === 1 ? '' : 's'}`;
}

function inningsCard(match, n, list) {
  const last = list.at(-1).score, target = last.target ?? null;
  const bat = new Map(), bowl = new Map(), overs = new Map(), fow = [], partnerships = [];
  const batter = name => bat.get(name) ?? bat.set(name, { name, runs: 0, balls: 0, fours: 0, sixes: 0, out: false, wicketBy: null }).get(name);
  let seg = null, extras = 0, legal = 0;
  for (const b of list) {
    const st = batter(b.striker); batter(b.nonStriker);
    const bw = bowl.get(b.bowler) ?? bowl.set(b.bowler, { name: b.bowler, legalBalls: 0, maidens: 0, runs: 0, wickets: 0, wides: 0, noBalls: 0 }).get(b.bowler);
    if (b.extra !== 'wd') st.balls++;
    st.runs += b.batterRuns;
    if (b.batterRuns === 4) st.fours++;
    if (b.batterRuns === 6) st.sixes++;
    bw.runs += b.runs;
    if (!b.extra) { bw.legalBalls++; legal++; }
    if (b.extra === 'wd') bw.wides++;
    if (b.extra === 'nb') bw.noBalls++;
    if (b.extra) extras += b.runs;
    const ov = overs.get(`${b.bowler}|${b.over}`) ?? { bw, runs: 0, legal: 0 };
    ov.runs += b.runs; if (!b.extra) ov.legal++;
    overs.set(`${b.bowler}|${b.over}`, ov);
    seg ??= { batters: [b.striker, b.nonStriker], runs: 0, balls: 0 };
    seg.runs += b.runs; if (!b.extra) seg.balls++;
    if (b.wicket) {
      st.out = true; st.wicketBy = b.bowler; bw.wickets++;
      fow.push({ wicket: fow.length + 1, batter: b.striker, runs: b.score.runs, overs: b.score.overs });
      partnerships.push({ wicket: fow.length, ...seg, unbeaten: false });
      seg = null;
    }
  }
  if (seg) partnerships.push({ wicket: fow.length + 1, ...seg, unbeaten: true });
  for (const o of overs.values()) if (o.legal === 6 && o.runs === 0) o.bw.maidens++;
  return {
    innings: n, battingTeam: match.teams[(n - 1) % 2], bowlingTeam: match.teams[n % 2],
    runs: last.runs, wickets: last.wickets, overs: last.overs, runRate: last.runRate, target,
    completed: last.wickets === 10 || legal >= 120 || (target !== null && last.runs >= target), extras,
    batting: [...bat.values()].map(x => ({ ...x, strikeRate: x.balls ? r2(x.runs * 100 / x.balls) : 0 })),
    bowling: [...bowl.values()].map(({ legalBalls, ...x }) => ({ ...x, overs: oversOf(legalBalls), economy: legalBalls ? r2(x.runs * 6 / legalBalls) : 0 })),
    fallOfWickets: fow, partnerships,
  };
}

export function buildScorecard(match, balls) {
  const groups = new Map();
  for (const b of balls) groups.set(b.innings, [...(groups.get(b.innings) ?? []), b]);
  const innings = [...groups].map(([n, list]) => inningsCard(match, n, list));
  return { teams: match.teams, status: match.status, innings, currentInnings: innings.at(-1)?.innings ?? null,
    result: describeResult(innings[0], innings[1]), latestBall: balls.at(-1)?.seq ?? 0 };
}
