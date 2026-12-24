import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from './auth';
import { message } from './api';
export default function AuthPage({ mode }) {
  const { user, sign } = useAuth();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const signup = mode === 'signup';
  if (user) return <Navigate to={user.role === 'admin' ? '/admin' : '/'} replace />;
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try { await sign(mode, Object.fromEntries(new FormData(e.target))); }
    catch (err) { setError(message(err)); setBusy(false); }
  }
  const field = (name, label, props) => <label className="block">{label}<input name={name} required {...props} /></label>;
  return (
    <form onSubmit={submit} className="mx-auto max-w-sm space-y-4">
      <h1 className="text-2xl font-bold">{signup ? 'Create account' : 'Log in'}</h1>
      {signup && field('name', 'Name', { maxLength: 50, autoComplete: 'name' })}
      {field('email', 'Email', { type: 'email', autoComplete: 'email' })}
      {field('password', 'Password', { type: 'password', minLength: signup ? 8 : 1, autoComplete: signup ? 'new-password' : 'current-password' })}
      {error && <p role="alert" className="text-red-400">{error}</p>}
      <button disabled={busy} className="w-full rounded bg-amber-400 p-3 font-bold text-slate-950 disabled:opacity-50">{busy ? 'Please wait…' : signup ? 'Sign up' : 'Log in'}</button>
      <Link className="block text-amber-300 underline" to={signup ? '/login' : '/signup'}>{signup ? 'I already have an account' : 'Create an account'}</Link>
    </form>
  );
}
