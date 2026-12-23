import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate, Link } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth';
import AuthPage from './AuthPage';
import AdminDashboard from './AdminDashboard';
import MatchCentre from './MatchCentre';
import Logo from './Logo';
import './index.css';
function Dashboard() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'admin') return <Navigate to="/admin" replace />;
  return <MatchCentre />;
}
function App() {
  const { user, loading, error, restore, logout } = useAuth();
  if (loading) return <p role="status" className="p-6">Loading…</p>;
  if (error) return <div role="alert" className="p-6">{error} <button onClick={restore} className="underline">Retry</button></div>;
  return (
    <>
      <nav className="flex justify-between border-b border-slate-800 bg-slate-900 p-4">
        <Link to="/" aria-label="Krikbuzz Live home"><Logo /></Link>
        {user ? <button onClick={logout}>Log out</button> : <Link to="/login">Log in</Link>}
      </nav>
      <main className="mx-auto max-w-4xl p-4">
        <Routes>
          <Route path="/login" element={<AuthPage key="l" mode="login" />} />
          <Route path="/signup" element={<AuthPage key="s" mode="signup" />} />
          <Route path="/" element={<Dashboard />} />
          <Route path="/live" element={user ? <MatchCentre /> : <Navigate to="/login" replace />} />
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  );
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthProvider><App /></AuthProvider></BrowserRouter>);
