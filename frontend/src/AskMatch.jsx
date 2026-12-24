import { useState } from 'react';
import { api, message } from './api';

const SOURCE = { ai: 'AI answer', rules: 'Answered directly from match data' };

export default function AskMatch({ matchId }) {
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  async function ask(e) {
    e.preventDefault();
    if (!question.trim() || busy) return;
    setBusy(true); setError(''); setResult(null);
    try { setResult((await api.post(`/api/matches/${matchId}/ask`, { question })).data); }
    catch (err) { setError(message(err)); }
    finally { setBusy(false); }
  }
  return (
    <section aria-label="Ask the match">
      <h2 className="font-bold">Ask the match</h2>
      <form onSubmit={ask} className="mt-2 flex gap-2">
        <input value={question} onChange={e => setQuestion(e.target.value)} maxLength={200} aria-label="Question" placeholder="e.g. Who is the top scorer?" />
        <button disabled={busy || !question.trim()} className="rounded bg-amber-400 px-5 font-bold text-slate-950 disabled:opacity-50">{busy ? 'Thinking…' : 'Ask'}</button>
      </form>
      {error && <p role="alert" className="mt-2 text-red-400">{error}</p>}
      {result && (
        <div role="status" className="mt-2 rounded-lg bg-slate-900 p-3">
          <p>{result.answer}</p>
          <p className="mt-1 text-xs text-slate-500">{[SOURCE[result.source], `based on ball ${result.asOfBall}`].filter(Boolean).join(' · ')}</p>
        </div>)}
    </section>
  );
}
