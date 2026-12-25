import { WebSocketServer } from 'ws';

export const wire = ({ state, _id, ...b }) => ({ type: 'ball', ...b });
export const parseSeq = v => (/^\d+$/.test(v ?? '') ? Number(v) : null);

export function createHub(store) {
  const clients = new Set();
  async function connect(ws, req) {
    const q = new URL(req.url, 'http://x').searchParams;
    const id = q.get('matchId'), since = parseSeq(q.get('since'));
    ws.on('error', () => ws.terminate());
    ws.on('close', () => clients.delete(ws));
    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    // Subscribe BEFORE reading history; hold live balls until replay is sent.
    ws.matchId = id;
    ws.chat = q.get('chat') === '1'; // chat events go only to clients that ask, so ball-only clients see just balls
    ws.queue = [];
    clients.add(ws);
    try {
      if (!(await store.get(id))) return ws.close(1008, 'Unknown match');
      let last = since ?? 0;
      if (since !== null)
        for (const b of await store.since(id, since)) { ws.send(JSON.stringify(wire(b))); last = b.seq; }
      for (const b of ws.queue) if (b.type !== 'ball' || b.seq > last) ws.send(JSON.stringify(b));
      ws.queue = null;
    } catch { ws.close(1011, 'Replay failed'); }
  }
  return {
    attach(server, policy = { allowed: () => true }) {
      new WebSocketServer({ server, path: '/ws', maxPayload: 1024,
        // same allow-list as CORS; clients that send no Origin (scripts, load tests) still connect
        verifyClient: (info, done) => (policy.allowed(info.origin) ? done(true) : done(false, 403, 'Origin not allowed')) })
        .on('connection', connect);
      const beat = setInterval(() => {
        for (const ws of clients) {
          if (!ws.alive) { ws.terminate(); continue; }
          ws.alive = false; ws.ping();
        }
      }, 30000);
      server.on('close', () => clearInterval(beat));
    },
    watchers: matchId => [...clients].filter(ws => ws.matchId === matchId).length,
    broadcastEvent(matchId, event) {
      const text = JSON.stringify(event);
      for (const ws of clients) {
        if (ws.matchId !== matchId || !ws.chat) continue;
        if (ws.queue) ws.queue.push(event);
        else if (ws.readyState === ws.OPEN) ws.send(text);
      }
    },
    broadcast(ball) {
      const msg = wire(ball), text = JSON.stringify(msg);
      for (const ws of clients) {
        if (ws.matchId !== ball.matchId) continue;
        if (ws.queue) ws.queue.push(msg);
        else if (ws.readyState === ws.OPEN) ws.send(text);
      }
    },
  };
}
