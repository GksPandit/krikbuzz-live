import { randomUUID } from 'node:crypto';
import { nextBall, inningsOver } from './score.js';

export function createEngine(store, broadcast, ms = 2500, afterBall) {
  const owner = randomUUID();
  const runners = new Map(); // one runner per match in this process

  function runner(id) {
    let busy = false, prev;
    async function tick() {
      if (busy) return;
      busy = true;
      try {
        // a database lease stops a second server simulating the same match
        if (!(await store.claim(id, owner))) { prev = undefined; return; }
        prev ??= await store.last(id);
        if (id !== 'demo' && prev && prev.innings >= 2 && inningsOver(prev.state)) {
          await store.setStatus(id, 'completed');
          return stop(id);
        }
        const ball = nextBall(prev, id);
        await store.insert(ball); // persist first; unique (matchId, seq)
        prev = ball;
        broadcast(ball);
        await store.saveState(id, ball);
        afterBall?.(ball).catch(e => console.error('settle failed:', e.message)); // never blocks the feed
      } catch (e) {
        prev = undefined;
        console.error('tick failed:', e.message);
      } finally { busy = false; }
    }
    return { tick, timer: setInterval(tick, ms) };
  }
  function start(id) { if (!runners.has(id)) runners.set(id, runner(id)); }
  function stop(id) { clearInterval(runners.get(id)?.timer); runners.delete(id); }
  return {
    start, stop,
    tick: id => runners.get(id)?.tick(),
    close: () => [...runners.keys()].forEach(stop),
    async resume() {
      if (!(await store.get('demo'))) await store.create('demo', ['India', 'Australia']);
      for (const m of await store.list()) if (m.status === 'live') start(m._id);
    },
  };
}
