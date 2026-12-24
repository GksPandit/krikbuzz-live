// Verified facts, computed in code from stored balls. The AI is only ever shown this object.
export const NOT_TRACKED = ['real player names (players are labelled Batter N and Bowler N)', 'dismissal types and fielders',
  'player career statistics', 'other matches or earlier games', 'venue, weather and pitch', 'win predictions and probabilities'];
export const UNAVAILABLE = 'That information is not available in the match data.';

function summarise(match, n, list) {
  const last = list.at(-1).score, bats = {}, bowls = {}, fow = [];
  let extras = 0;
  for (const b of list) {
    const bt = bats[b.striker] ??= { name: b.striker, runs: 0, balls: 0, fours: 0, sixes: 0, out: false };
    const bw = bowls[b.bowler] ??= { name: b.bowler, legalBalls: 0, runsConceded: 0, wickets: 0, wides: 0, noBalls: 0 };
    if (b.extra !== 'wd') bt.balls++;
    bt.runs += b.batterRuns;
    if (b.batterRuns === 4) bt.fours++;
    if (b.batterRuns === 6) bt.sixes++;
    if (!b.extra) bw.legalBalls++;
    bw.runsConceded += b.runs;
    if (b.extra === 'wd') bw.wides++;
    if (b.extra === 'nb') bw.noBalls++;
    if (b.extra) extras += b.runs;
    if (b.wicket) { bt.out = true; bw.wickets++; fow.push({ wicket: fow.length + 1, batter: b.striker, runs: b.score.runs, overs: b.score.overs }); }
  }
  const batters = Object.values(bats);
  const bowlers = Object.values(bowls).map(x => ({ ...x, overs: `${Math.floor(x.legalBalls / 6)}.${x.legalBalls % 6}` }));
  const legal = bowlers.reduce((s, x) => s + x.legalBalls, 0), target = last.target ?? null;
  const completed = last.wickets === 10 || legal >= 120 || (target !== null && last.runs >= target);
  return { innings: n, battingTeam: match.teams[(n - 1) % 2], runs: last.runs, wickets: last.wickets, overs: last.overs,
    runRate: last.runRate, target, completed, runsNeeded: target !== null && !completed ? target - last.runs : null,
    ballsRemaining: completed ? 0 : 120 - legal, extras, fours: batters.reduce((s, x) => s + x.fours, 0),
    sixes: batters.reduce((s, x) => s + x.sixes, 0), batters, bowlers, fallOfWickets: fow };
}

export function buildFacts(match, balls) {
  const groups = new Map();
  for (const b of balls) groups.set(b.innings, [...(groups.get(b.innings) ?? []), b]);
  return {
    match: { teams: match.teams, status: match.status },
    latestBall: balls.at(-1).seq, currentInnings: balls.at(-1).innings,
    innings: [...groups].map(([n, list]) => summarise(match, n, list)),
    lastBalls: balls.slice(-6).map(b => ({ overs: b.score.overs, bowler: b.bowler, batter: b.striker, runs: b.runs, extra: b.extra, wicket: b.wicket })),
    notTracked: NOT_TRACKED,
  };
}

// Used when Gemini is off or fails, and always correct because it only reads the facts.
export function ruleAnswer(question, facts) {
  const s = question.toLowerCase(), cur = facts.innings.find(i => i.innings === facts.currentInnings), team = cur.battingTeam;
  const player = s.match(/\b(batter|bowler) (\d+)\b/);
  if (player) {
    const name = `${player[1][0].toUpperCase()}${player[1].slice(1)} ${player[2]}`;
    const bt = cur.batters.find(x => x.name === name), bw = cur.bowlers.find(x => x.name === name);
    if (bt) return `${name} has ${bt.runs} runs from ${bt.balls} balls (${bt.fours} fours, ${bt.sixes} sixes) and is ${bt.out ? 'out' : 'not out'}.`;
    if (bw) return `${name} has ${bw.wickets} wicket(s) for ${bw.runsConceded} runs in ${bw.overs} overs.`;
    return UNAVAILABLE;
  }
  if (/top scor|most runs|highest scor|best bat/.test(s)) {
    const top = [...cur.batters].sort((a, b) => b.runs - a.runs)[0];
    return `${top.name} is the top scorer for ${team} with ${top.runs} runs from ${top.balls} balls.`;
  }
  if (/best bowl|most wickets|top wicket/.test(s)) {
    const b = [...cur.bowlers].sort((x, y) => y.wickets - x.wickets || x.runsConceded - y.runsConceded)[0];
    return `${b.name} has ${b.wickets} wicket(s) for ${b.runsConceded} runs in ${b.overs} overs.`;
  }
  if (/target|need|require|chase/.test(s)) {
    if (cur.target === null) return 'There is no target yet: the first innings is in progress.';
    return cur.runsNeeded !== null ? `${team} need ${cur.runsNeeded} more runs from ${cur.ballsRemaining} balls.`
      : `The chase is over: ${team} finished on ${cur.runs}/${cur.wickets} against a target of ${cur.target}.`;
  }
  if (/run rate|economy|\brr\b/.test(s)) return `The run rate is ${cur.runRate} for ${team}.`;
  if (/last ball|latest|previous ball|just happened/.test(s)) {
    const l = facts.lastBalls.at(-1);
    return `At ${l.overs} overs, ${l.bowler} to ${l.batter}: ${l.wicket ? 'a wicket' : l.extra === 'wd' ? 'a wide' : l.extra ? 'a no ball' : `${l.runs} run(s)`}.`;
  }
  if (/wicket/.test(s) && /how many|fallen|down|lost/.test(s)) return `${team} have lost ${cur.wickets} wicket(s).`;
  if (/boundar|\bfours?\b|\bsix(es)?\b/.test(s)) return `${team} have hit ${cur.fours} fours and ${cur.sixes} sixes.`;
  if (/extra|\bwides?\b|no.?ball/.test(s)) return `${cur.extras} runs have come from extras.`;
  if (/score|runs|overs|how many|status/.test(s)) return `${team} are ${cur.runs}/${cur.wickets} after ${cur.overs} overs (run rate ${cur.runRate}).`;
  return null;
}

// Guard against invented numbers and names: every number must appear in the facts, and
// capitalised words (other than sentence starts and SHOUTING) must be words the facts contain.
const numbers = s => s.match(/\d+(?:\.\d+)?/g) ?? [];
export function isGrounded(text, facts) {
  const json = JSON.stringify(facts), allowed = new Set(numbers(json));
  const vocab = new Set((json.match(/[A-Za-z]+/g) ?? []).map(w => w.toLowerCase()));
  if (numbers(text).some(n => !allowed.has(n))) return false;
  return text.split(/(?<=[.!?])\s+/).every(sentence =>
    (sentence.match(/[A-Za-z][A-Za-z'’-]*/g) ?? []).slice(1).every(w => !/^[A-Z][a-z]/.test(w) || vocab.has(w.toLowerCase()) || w === 'I'));
}
