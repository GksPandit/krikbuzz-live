import { useEffect, useState } from 'react';
import { api, message } from './api';

export default function Leaderboard({ matchId }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const load = () => api.get(`/api/matches/${matchId}/leaderboard`)
      .then(r => { setRows(r.data.leaderboard); setError(''); }).catch(e => setError(message(e)));
    load();
    const t = setInterval(load, 10000); // refreshes after each over is scored
    return () => clearInterval(t);
  }, [matchId]);
  return (
    <section>
      <h2 className="font-bold">Leaderboard</h2>
      {error && <p role="alert" className="text-red-400">{error}</p>}
      {!rows ? !error && <p role="status">Loading…</p> : rows.length === 0 ? <p className="text-slate-400">No scored predictions yet.</p> : (
        <table className="w-full text-left"><thead className="text-slate-400"><tr><th>Rank</th><th>Username</th><th>Points</th></tr></thead>
          <tbody>{rows.map(r => <tr key={r.username + r.rank} className="border-t border-slate-800"><td>{r.rank}</td><td>{r.username}</td><td>{r.points}</td></tr>)}</tbody></table>
      )}
    </section>
  );
}
