import { useEffect, useState } from 'react';
import { api, message } from './api';

const BUCKETS = ['0-5', '6-10', '11+'];

export default function Predict({ match, score, latest }) {
  const [mine, setMine] = useState([]);
  const [note, setNote] = useState('');
  const load = () => api.get(`/api/matches/${match.id}/predictions/me`).then(r => setMine(r.data.predictions)).catch(() => {});
  useEffect(() => { load(); }, [match.id, latest?.over]);
  if (!latest || match.status !== 'live') return null;
  const ended = score.wickets === 10 || score.overs === '20.0' || (score.target && score.runs >= score.target);
  const open = ended ? { innings: latest.innings + 1, over: 0 } : { innings: latest.innings, over: latest.over + 1 };
  const current = mine.find(p => p.innings === open.innings && p.over === open.over);
  async function pick(bucket) {
    setNote('');
    try { await api.post(`/api/matches/${match.id}/predictions`, { ...open, bucket }); await load(); }
    catch (e) { setNote(message(e)); }
  }
  return (
    <section className="rounded-lg bg-slate-900 p-4">
      <h2 className="font-bold">Predict runs in over {open.over + 1}</h2>
      {current ? <p>Your pick: <b className="text-amber-300">{current.bucket}</b></p> : (
        <div className="mt-2 flex gap-2">
          {BUCKETS.map(b => <button key={b} onClick={() => pick(b)} className="rounded bg-amber-400 px-4 py-2 font-bold text-slate-950">{b}</button>)}
        </div>
      )}
      <p role="alert" className="text-red-400">{note}</p>
      {mine.length > 0 && <ul className="mt-2 text-sm text-slate-400">
        {mine.slice(0, 5).map(p => <li key={`${p.innings}-${p.over}`}>Over {p.over + 1}: {p.bucket} · {p.points === null ? 'pending' : `${p.points} pts`}</li>)}
      </ul>}
    </section>
  );
}
