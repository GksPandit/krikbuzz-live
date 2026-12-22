import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, message } from './api';

export default function MatchControls() {
  const [note, setNote] = useState('');
  async function submit(e) {
    e.preventDefault();
    const action = e.nativeEvent.submitter.value;
    const { id, a, b } = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const { data } = await api.post(`/api/matches/${id}/simulate`, { action, ...(a && b && { teams: [a, b] }) });
      setNote(`${data.id} is ${data.status}`);
    } catch (err) { setNote(message(err)); }
  }
  return (
    <form onSubmit={submit} className="mt-4 max-w-sm space-y-3">
      <h2 className="font-bold">Match controls</h2>
      <label className="block">Match id<input name="id" required pattern="[a-z0-9\-]{1,30}" /></label>
      <label className="block">Team 1 (new match)<input name="a" maxLength={30} /></label>
      <label className="block">Team 2 (new match)<input name="b" maxLength={30} /></label>
      <button value="start" className="mr-3 rounded bg-amber-400 px-4 py-2 font-bold text-slate-950">Create / start</button>
      <button value="stop" className="rounded border border-slate-600 px-4 py-2">Stop</button>
      <p role="status">{note}</p>
      <Link to="/live" className="text-amber-300 underline">Open match centre</Link>
    </form>
  );
}
