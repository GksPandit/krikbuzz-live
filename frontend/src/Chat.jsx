import { useEffect, useRef, useState } from 'react';
import { api, message } from './api';
import { useAuth } from './auth';

const time = iso => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export default function Chat({ matchId, status, handlerRef }) {
  const { user } = useAuth();
  const [messages, setMessages] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const box = useRef(null), stick = useRef(true);
  const connected = status === 'Connected';

  const add = incoming => setMessages(list => {
    const byId = new Map((list ?? []).map(m => [m.id, m]));
    incoming.forEach(m => byId.set(m.id, m));
    return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(-200);
  });
  function load() {
    setError('');
    api.get(`/api/matches/${matchId}/chat`).then(r => setMessages(list => {
      const fetched = r.data.messages, newest = fetched.at(-1)?.createdAt ?? '';
      const extra = (list ?? []).filter(m => m.createdAt > newest && !fetched.some(f => f.id === m.id));
      return [...fetched, ...extra];
    })).catch(e => setError(message(e)));
  }
  useEffect(load, [matchId, connected]); // on open, and again after every reconnect to catch up

  useEffect(() => {
    handlerRef.current = ev => {
      if (ev.type === 'chat') add([ev]);
      else if (ev.type === 'chat_deleted') setMessages(l => l?.filter(m => m.id !== ev.id));
      else if (ev.type === 'chat_muted' && ev.userId === user.id)
        setNotice(ev.until ? `You are muted until ${time(ev.until)}.` : 'You can chat again.');
    };
    return () => { handlerRef.current = null; };
  }, [user.id]);

  useEffect(() => { if (stick.current && box.current) box.current.scrollTop = box.current.scrollHeight; }, [messages]);
  const onScroll = () => { const b = box.current; stick.current = b.scrollHeight - b.scrollTop - b.clientHeight < 40; };

  async function send(e) {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true); setNotice('');
    try {
      const r = await api.post(`/api/matches/${matchId}/chat`, { text });
      add([r.data.message]); setText(''); stick.current = true;
    } catch (err) { setNotice(message(err)); }
    finally { setSending(false); }
  }
  const run = p => p.catch(e => setNotice(message(e)));
  const remove = id => run(api.delete(`/api/matches/${matchId}/chat/${id}`).then(() => setMessages(l => l.filter(m => m.id !== id))));
  const mute = m => run(api.post(`/api/matches/${matchId}/chat/mute`, { userId: m.userId, minutes: 10 }).then(() => setNotice(`${m.username} muted for 10 minutes.`)));

  return (
    <section aria-label="Live chat">
      <div className="flex items-center justify-between">
        <h2 className="font-bold">Live chat</h2>
        <span className={connected ? 'text-emerald-400' : 'text-amber-400'}>● {connected ? 'Live' : status}</span>
      </div>
      <div ref={box} onScroll={onScroll} role="log" aria-live="polite" className="mt-2 h-72 space-y-2 overflow-y-auto rounded-lg bg-slate-900 p-3">
        {messages === null ? (!error && <p role="status">Loading chat…</p>)
          : messages.length === 0 ? <p className="text-slate-400">No messages yet. Say hello!</p>
          : messages.map(m => (
            <div key={m.id} className="break-words">
              <span className="mr-1 text-xs text-slate-500">{time(m.createdAt)}</span>
              <b className={m.userId === user.id ? 'text-amber-300' : 'text-sky-300'}>{m.username}</b>: {m.text}
              {user.role === 'admin' && (
                <span className="ml-2 space-x-2 text-xs">
                  <button onClick={() => remove(m.id)} className="text-red-400 underline">Delete</button>
                  {m.userId !== user.id && <button onClick={() => mute(m)} className="text-amber-400 underline">Mute 10m</button>}
                </span>)}
            </div>))}
      </div>
      {error && <p role="alert" className="text-red-400">{error} <button onClick={load} className="underline">Retry</button></p>}
      <p role="alert" className="min-h-6 text-amber-300">{notice}</p>
      <form onSubmit={send} className="flex gap-2">
        <input value={text} onChange={e => setText(e.target.value)} maxLength={300} placeholder="Message the fans…" aria-label="Chat message" />
        <button disabled={sending || !text.trim()} className="rounded bg-amber-400 px-5 font-bold text-slate-950 disabled:opacity-50">{sending ? '…' : 'Send'}</button>
      </form>
    </section>
  );
}
