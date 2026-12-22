import WebSocket from 'ws';
const url = process.argv[2] ?? 'ws://localhost:4000';
const seen = Array.from({ length: 50 }, () => []);
let worst = 0;
const sockets = seen.map(list => new WebSocket(`${url}/ws?matchId=demo`).on('message', m => {
  const b = JSON.parse(m);
  list.push(b.seq);
  worst = Math.max(worst, Date.now() - b.ts); // remote runs include clock difference
}));
setTimeout(() => {
  console.log({ clients: 50, minBalls: Math.min(...seen.map(l => l.length)),
    clientsWithGaps: seen.filter(l => l.some((s, i) => i && s !== l[i - 1] + 1)).length, worstLatencyMs: worst });
  sockets.forEach(s => s.close());
}, 30000);
