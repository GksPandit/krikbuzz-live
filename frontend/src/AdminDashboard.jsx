import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from './auth';
import { api, message } from './api';
import MatchControls from './MatchControls';

export default function AdminDashboard() {
  const { user } = useAuth();
  const [admin, setAdmin] = useState(null);
  const [error, setError] = useState('');
  const isAdmin = user?.role === 'admin';
  useEffect(() => {
    if (!isAdmin) return;
    api.get('/api/admin/me').then(r => setAdmin(r.data.user)).catch(e => setError(message(e)));
  }, [isAdmin]);
  if (!user) return <Navigate to="/login" replace />;
  if (!isAdmin) return <Navigate to="/" replace />;
  if (error) return <p role="alert" className="text-red-400">{error}</p>;
  if (!admin) return <p role="status">Loading…</p>;
  return (
    <section>
      <h1 className="text-2xl font-bold">Admin dashboard</h1>
      <p className="text-slate-400">{admin.name}, signed in as {admin.role}.</p>
      <MatchControls />
    </section>
  );
}
