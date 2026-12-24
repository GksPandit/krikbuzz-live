import { useEffect, useRef, useState } from 'react';
import { api, message } from './api';
import Predict from './Predict';
import Leaderboard from './Leaderboard';
import Chat from './Chat';
import AskMatch from './AskMatch';

const WS = (import.meta.env.VITE_API_URL ?? 'http://localhost:4000').replace(/^http/, 'ws');

function useFeed(match, onEvent) {
  const [balls, setBalls] = useState([]);
  const [status, setStatus] = useState('Connecting…');
  useEffect(() => {
    let ws, retry, watchdog, delay = 500;
    let last = Math.max(0, match.lastSeq - 30);
    setBalls([]);
    function reconnect() {
      clearTimeout(retry); clearTimeout(watchdog);
      if (ws) { ws.onclose = ws.onmessage = null; ws.close(); }
      setStatus('Reconnecting…');
      retry = setTimeout(open, delay);
      delay = Math.min(delay * 2, 5000);
    }
    const watch = () => { clearTimeout(watchdog); watchdog = setTimeout(reconnect, 10000); };
    function open() {
      ws = new WebSocket(`${WS}/ws?matchId=${match.id}&since=${last}&chat=1`);
      ws.onopen = () => { delay = 500; setStatus('Connected'); watch(); };
      ws.onclose = reconnect;
      ws.onmessage = e => {
        const b = JSON.parse(e.data);
        if (b.type === 'commentary') return setBalls(list => list.map(x => x.seq === b.seq ? { ...x, commentary: b.text, commentarySource: 'ai' } : x));
        if (b.type !== 'ball') return onEvent.current?.(b); // chat events
        watch();
        if (b.seq <= last) return;
        if (b.seq > last + 1) return reconnect(); // gap: replay from last
        last = b.seq;
        setBalls(list => [b, ...list].slice(0, 30));
      };
    }
    open();
    return () => { clearTimeout(retry); clearTimeout(watchdog); ws.onclose = ws.onmessage = null; ws.close(); };
  }, [match.id]);
  return { balls, status };
}

const label = b => b.wicket ? 'W' : b.extra ?? b.runs;

function Live({ match }) {
  const chatEvents = useRef(null);
  const { balls, status } = useFeed(match, chatEvents);
  const latest = balls[0];
  const score = latest?.score ?? match.score;
  const batting = match.teams[((latest?.innings ?? match.innings) - 1) % 2];
  return (
    <section className="space-y-4">
      <p role="status" className={status === 'Connected' ? 'text-emerald-400' : 'text-amber-400'}>● {status}</p>
      <div className="rounded-lg bg-slate-900 p-4">
        <p className="text-slate-400">{match.teams.join(' vs ')} · {match.status}</p>
        {score ? <>
          <p className="text-3xl font-black">{batting} {score.runs}/{score.wickets}</p>
          <p>Overs {score.overs} · Run rate {score.runRate}{score.target ? ` · Target ${score.target}` : ''}</p>
        </> : <p>Waiting for the first ball…</p>}
      </div>
      <ul aria-label="Recent balls" className="flex gap-2 overflow-x-auto">
        {balls.slice(0, 12).reverse().map(b => <li key={b.seq} className="min-w-10 rounded-full bg-slate-800 p-2 text-center">{label(b)}</li>)}
      </ul>
      <Predict match={match} score={latest?.score} latest={latest} />
      <Leaderboard matchId={match.id} />
      <AskMatch matchId={match.id} />
      <Chat matchId={match.id} status={status} handlerRef={chatEvents} />
      <h2 className="font-bold">Commentary</h2>
      <ol className="divide-y divide-slate-800">
        {balls.map(b => <li key={b.seq} className="py-2"><b className="mr-2 text-amber-300">{b.over}.{b.ball}</b>{b.commentary}{b.commentarySource === 'ai' && <span className="ml-2 rounded bg-slate-800 px-1 text-xs text-amber-300">AI</span>}</li>)}
      </ol>
    </section>
  );
}

export default function MatchCentre() {
  const [matches, setMatches] = useState(null);
  const [id, setId] = useState('demo');
  const [error, setError] = useState('');
  function load() {
    setError('');
    api.get('/api/matches').then(r => setMatches(r.data.matches)).catch(e => setError(message(e)));
  }
  useEffect(load, []);
  if (error) return <p role="alert">{error} <button onClick={load} className="underline">Retry</button></p>;
  if (!matches) return <p role="status">Loading…</p>;
  const match = matches.find(m => m.id === id) ?? matches[0];
  if (!match) return <p>No matches yet.</p>;
  return (
    <div className="space-y-3">
      <label className="block">Match <select value={match.id} onChange={e => setId(e.target.value)} className="rounded bg-slate-900 p-2">
        {matches.map(m => <option key={m.id} value={m.id}>{m.teams.join(' vs ')} ({m.id})</option>)}
      </select></label>
      <Live key={match.id} match={match} />
    </div>
  );
}
