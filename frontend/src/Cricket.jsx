import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api, message } from './api';

function useGet(url) {
  const [state, set] = useState({ loading: true });
  const load = () => { set({ loading: true }); api.get(url).then(r => set({ data: r.data })).catch(e => set({ error: message(e) })); };
  useEffect(load, [url]);
  return [state, load];
}
function Async({ state, retry, children }) {
  if (state.loading) return <p role="status">Loading…</p>;
  if (state.error) return <p role="alert" className="text-red-400">{state.error} <button onClick={retry} className="underline">Retry</button></p>;
  return children(state.data);
}
const LEAD = {
  not_configured: 'Real-world cricket data is not set up on this server, so only demo matches are shown.',
  budget_exhausted: 'The daily limit for real cricket data has been reached. Saved data is shown where available.',
  rate_limited: 'The cricket data provider is busy. Please try again in a minute.',
  provider_error: 'Real-world cricket data could not be loaded right now.',
};
const Notice = ({ provider }) => provider && provider.ok === false
  ? <p role="status" className="rounded bg-slate-900 p-3 text-amber-300">{LEAD[provider.code] ?? LEAD.provider_error}</p>
  : provider?.stale ? <p className="text-sm text-amber-300">Showing saved data; the provider could not be reached.</p> : null;
const when = m => (m.dateTimeGMT ? new Date(`${m.dateTimeGMT}${/Z|[+-]\d\d:?\d\d$/.test(m.dateTimeGMT) ? '' : 'Z'}`).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : m.date ?? 'Date not available');
const BADGE = { live: 'bg-red-500 text-white', upcoming: 'bg-slate-700', completed: 'bg-emerald-700' };

function MatchCard({ m }) {
  return (
    <li className="rounded-lg bg-slate-900 p-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={`rounded px-2 py-0.5 font-bold uppercase ${BADGE[m.state]}`}>{m.state}</span>
        {m.format && <span className="text-slate-400">{m.format}</span>}
        {m.source === 'simulator' && <span className="rounded bg-amber-400 px-2 py-0.5 font-bold text-slate-950">DEMO · SIMULATED</span>}
      </div>
      <Link to={`/match/${m.id}`} className="mt-1 block text-lg font-bold text-amber-300 hover:underline">{m.name ?? m.teams.map(t => t.name).join(' vs ')}</Link>
      {m.score.map((s, i) => <p key={i}>{s.inning}: <b>{s.runs}/{s.wickets}</b> ({s.overs} ov)</p>)}
      {m.status && <p className="text-slate-300">{m.status}</p>}
      <p className="text-sm text-slate-500">{m.venue ?? 'Venue not available'} · {when(m)}</p>
    </li>
  );
}
const MatchGrid = ({ matches }) => <ul className="grid gap-3 sm:grid-cols-2">{matches.map(m => <MatchCard key={m.id} m={m} />)}</ul>;
// Real matches first; simulated ones always sit apart under their own heading.
function Split({ matches, provider, empty }) {
  const real = matches.filter(m => m.source === 'provider'), demo = matches.filter(m => m.source === 'simulator');
  return (
    <>
      {real.length ? <MatchGrid matches={real} /> : provider?.ok === false ? null : <p className="text-slate-400">{empty}</p>}
      {demo.length > 0 && <div className="mt-3 space-y-2"><h3 className="text-sm font-bold uppercase text-amber-300">Demo matches · simulated, not real cricket</h3><MatchGrid matches={demo} /></div>}
    </>
  );
}

export function Home() {
  const [s, retry] = useGet('/api/cricket/matches');
  return (
    <div className="space-y-6">
      <section className="rounded-lg bg-slate-900 p-4">
        <h1 className="text-2xl font-black">Live cricket, ball by ball</h1>
        <p className="text-slate-400">Real fixtures and results from the data provider. Predictions, chat and Ask the match run on a simulated demo match: <Link to="/live" className="text-amber-300 underline">open the demo match centre</Link></p>
      </section>
      <Async state={s} retry={retry}>{d => (
        <>
          <Notice provider={d.provider} />
          {[['live', 'Live now'], ['upcoming', 'Upcoming'], ['completed', 'Recent results']].map(([st, title]) => (
            <section key={st}><h2 className="mb-2 text-xl font-bold">{title}</h2>
              <Split matches={d.matches.filter(m => m.state === st).slice(0, st === 'live' ? 8 : 4)} provider={d.provider} empty={`No ${st} matches right now.`} /></section>))}
        </>)}
      </Async>
    </div>
  );
}

export function MatchList({ state, title }) {
  const [sp] = useSearchParams();
  const [f, setF] = useState({ team: sp.get('team') ?? '', date: '', series: '' });
  const params = new URLSearchParams({ state, ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)) });
  const [s, retry] = useGet(`/api/cricket/matches?${params}`);
  const [series] = useGet('/api/cricket/series');
  const set = k => e => setF({ ...f, [k]: e.target.value });
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{title}</h1>
      <form onSubmit={e => e.preventDefault()} className="grid gap-2 sm:grid-cols-3">
        <label>Team<input value={f.team} onChange={set('team')} maxLength={40} placeholder="e.g. India" /></label>
        <label>Date<input type="date" value={f.date} onChange={set('date')} /></label>
        <label>Tournament
          <select value={f.series} onChange={set('series')} disabled={!series.data} className="w-full rounded border border-slate-600 bg-slate-900 p-3">
            <option value="">{series.data ? 'All tournaments' : 'Tournaments unavailable'}</option>
            {series.data?.series.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select></label>
      </form>
      <Async state={s} retry={retry}>{d => (<><Notice provider={d.provider} /><Split matches={d.matches} provider={d.provider} empty="No matches found for these filters." /></>)}</Async>
    </div>
  );
}

const Table = ({ head, rows }) => (
  <div className="overflow-x-auto"><table className="w-full text-left text-sm">
    <thead className="text-slate-400"><tr>{head.map((h, i) => <th key={h} scope="col" className={i ? 'px-2 text-right' : ''}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-slate-800">{r.map((c, j) => <td key={j} className={j ? 'px-2 text-right' : 'py-1'}>{c}</td>)}</tr>)}</tbody></table></div>
);

function ProviderInnings({ i }) {
  return (
    <section className="space-y-3 rounded-lg bg-slate-900 p-4">
      <h2 className="text-lg font-bold">{i.name ?? 'Innings'} <span className="text-xs font-normal text-slate-500">from the data provider</span></h2>
      <Table head={['Batter', 'R', 'B', '4s', '6s', 'SR']} rows={i.batting.map(b => [<>{b.name} <span className="text-xs text-slate-500">{b.dismissal ?? ''}</span></>, b.runs, b.balls ?? '-', b.fours ?? '-', b.sixes ?? '-', b.strikeRate ?? '-'])} />
      <Table head={['Bowler', 'O', 'M', 'R', 'W', 'Econ']} rows={i.bowling.map(b => [b.name, b.overs ?? '-', b.maidens ?? '-', b.runs, b.wickets ?? '-', b.economy ?? '-'])} />
    </section>
  );
}

function Innings({ i }) {
  return (
    <section className="space-y-3 rounded-lg bg-slate-900 p-4">
      <h2 className="text-lg font-bold">{i.battingTeam} innings: {i.runs}/{i.wickets} ({i.overs} ov, RR {i.runRate}){i.target ? ` · target ${i.target}` : ''}</h2>
      <Table head={['Batter', 'R', 'B', '4s', '6s', 'SR']} rows={i.batting.map(b => [<>{b.name} <span className="text-xs text-slate-500">{b.out ? `out (b ${b.wicketBy})` : 'not out'}</span></>, b.runs, b.balls, b.fours, b.sixes, b.strikeRate])} />
      <p className="text-sm text-slate-400">Extras: {i.extras}</p>
      <Table head={[`Bowler (${i.bowlingTeam})`, 'O', 'M', 'R', 'W', 'Econ']} rows={i.bowling.map(b => [b.name, b.overs, b.maidens, b.runs, b.wickets, b.economy])} />
      <h3 className="font-bold">Fall of wickets</h3>
      <p className="text-sm">{i.fallOfWickets.length ? i.fallOfWickets.map(w => `${w.runs}-${w.wicket} (${w.batter}, ${w.overs} ov)`).join(', ') : 'No wickets yet.'}</p>
      <h3 className="font-bold">Partnerships</h3>
      <ul className="text-sm">{i.partnerships.map(p => <li key={p.wicket}>Wicket {p.wicket}: {p.batters.join(' & ')}, {p.runs} runs from {p.balls} balls{p.unbeaten ? ' (unbroken)' : ''}</li>)}</ul>
    </section>
  );
}

export function MatchDetail() {
  const { id } = useParams();
  const [s, retry] = useGet(`/api/cricket/matches/${id}`);
  return (
    <Async state={s} retry={retry}>{d => (
      <div className="space-y-4">
        <MatchCard m={d.match} />
        {d.scorecard?.result && <p className="text-lg font-bold text-emerald-400">{d.scorecard.result}</p>}
        {d.match.source === 'simulator' && <Link to="/live" className="text-amber-300 underline">Open the live match centre</Link>}
        {d.match.source === 'provider' && d.match.score.length > 0 && <ul className="text-slate-300">{d.match.score.map((x, n) => <li key={n}>{x.inning}: {x.runs}/{x.wickets} ({x.overs} ov)</li>)}</ul>}
        {d.scorecard ? d.scorecard.innings.map(i => <Innings key={i.innings} i={i} />)
          : d.providerScorecard ? d.providerScorecard.map((i, n) => <ProviderInnings key={n} i={i} />)
          : <p className="text-slate-400">{d.scorecardNote ?? 'No balls have been bowled yet.'}</p>}
      </div>)}
    </Async>
  );
}

export function Players() {
  const [q, setQ] = useState(''), [term, setTerm] = useState('');
  const [s, retry] = useGet(term ? `/api/cricket/players?search=${encodeURIComponent(term)}` : '/api/cricket/status');
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Players</h1>
      <form onSubmit={e => { e.preventDefault(); setTerm(q.trim()); }} className="flex gap-2">
        <input value={q} onChange={e => setQ(e.target.value)} minLength={2} maxLength={40} aria-label="Search players" placeholder="Search a player by name" />
        <button className="rounded bg-amber-400 px-5 font-bold text-slate-950">Search</button>
      </form>
      {term ? <Async state={s} retry={retry}>{d => d.players.length === 0 ? <p className="text-slate-400">No players found.</p>
        : <ul className="divide-y divide-slate-800">{d.players.map(p => <li key={p.id} className="py-2"><Link className="text-amber-300 hover:underline" to={`/players/${p.id}`}>{p.name}</Link> <span className="text-slate-400">{p.country}</span></li>)}</ul>}</Async>
        : <p className="text-slate-400">Search by name to see a profile.</p>}
    </div>
  );
}

export function Player() {
  const { id } = useParams();
  const [s, retry] = useGet(`/api/cricket/players/${id}`);
  return (
    <Async state={s} retry={retry}>{({ player: p }) => (
      <div className="space-y-4">
        <div className="flex items-center gap-4">
          {p.image ? <img src={p.image} alt={p.name} className="h-24 w-24 rounded-full object-cover" /> : <div aria-hidden className="grid h-24 w-24 place-items-center rounded-full bg-slate-800 text-3xl">{p.name[0]}</div>}
          <div><h1 className="text-2xl font-bold">{p.name}</h1><p className="text-slate-400">{[p.country, p.role].filter(Boolean).join(' · ') || 'Details not available'}</p></div>
        </div>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[['Batting', p.battingStyle], ['Bowling', p.bowlingStyle], ['Born', p.dateOfBirth], ['Birthplace', p.placeOfBirth]].map(([k, v]) =>
            <div key={k} className="rounded bg-slate-900 p-3"><dt className="text-xs text-slate-500">{k}</dt><dd>{v ?? 'Not available'}</dd></div>)}
        </dl>
        <h2 className="font-bold">Statistics</h2>
        {p.stats.length ? <Table head={['Category', 'Format', 'Stat', 'Value']} rows={p.stats.map(x => [x.category ?? '', x.format ?? '', x.name, x.value])} />
          : <p className="text-slate-400">Statistics are not available from the data provider for this player.</p>}
        <p className="text-sm text-slate-500">Recent performances and playing XI are not available from the connected provider.</p>
      </div>)}
    </Async>
  );
}

export function Teams() {
  const [s, retry] = useGet('/api/cricket/teams');
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Teams</h1>
      <Async state={s} retry={retry}>{d => (<>
        {d.provider.stale && <p className="text-sm text-amber-300">Showing saved data; the provider could not be reached.</p>}
        {d.teams.length === 0 ? <p className="text-slate-400">No teams found in the current match lists.</p> : (
          <ul className="grid gap-3 sm:grid-cols-3">{d.teams.map(t => (
            <li key={t.name} className="flex items-center gap-3 rounded-lg bg-slate-900 p-3">
              {t.img ? <img src={t.img} alt="" className="h-10 w-10 rounded-full object-cover" /> : <div aria-hidden className="grid h-10 w-10 place-items-center rounded-full bg-slate-800">{t.name[0]}</div>}
              <div><Link to={`/schedule?team=${encodeURIComponent(t.name)}`} className="font-bold text-amber-300 hover:underline">{t.name}</Link>
                <p className="text-xs text-slate-500">{t.shortname ?? ''} · in {t.matches} listed match{t.matches === 1 ? '' : 'es'}</p></div>
            </li>))}</ul>)}
      </>)}</Async>
      <p className="text-sm text-slate-500">Teams appear when they are in the provider's current match lists.</p>
    </div>
  );
}
