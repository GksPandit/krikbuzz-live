import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate, Link, NavLink } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth';
import AuthPage from './AuthPage';
import AdminDashboard from './AdminDashboard';
import MatchCentre from './MatchCentre';
import { Home, MatchList, MatchDetail, Players, Player, Teams } from './Cricket';
import Logo from './Logo';
import './index.css';
function App() {
  const { user, loading, error, restore, logout } = useAuth();
  if (loading) return <p role="status" className="p-6">Loading…</p>;
  if (error) return <div role="alert" className="p-6">{error} <button onClick={restore} className="underline">Retry</button></div>;
  return (
    <>
      <nav className="border-b border-slate-800 bg-slate-900 p-4">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-5 gap-y-2">
          <Link to="/" aria-label="Krikbuzz Live home"><Logo /></Link>
          <div className="flex flex-wrap gap-4 text-sm font-semibold">
            {[['/', 'Home'], ['/live', 'Live'], ['/schedule', 'Schedule'], ['/results', 'Results'], ['/teams', 'Teams'], ['/players', 'Players']].map(([to, label]) =>
              <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => isActive ? 'text-amber-400' : 'text-slate-300 hover:text-white'}>{label}</NavLink>)}
          </div>
          <div className="ml-auto">{user ? <button onClick={logout}>Log out</button> : <Link to="/login">Log in</Link>}</div>
        </div>
      </nav>
      <main className="mx-auto max-w-4xl p-4">
        <Routes>
          <Route path="/login" element={<AuthPage key="l" mode="login" />} />
          <Route path="/signup" element={<AuthPage key="s" mode="signup" />} />
          <Route path="/" element={<Home />} />
          <Route path="/schedule" element={<MatchList state="upcoming" title="Schedule" />} />
          <Route path="/results" element={<MatchList state="completed" title="Results" />} />
          <Route path="/match/:id" element={<MatchDetail />} />
          <Route path="/teams" element={<Teams />} />
          <Route path="/players" element={<Players />} />
          <Route path="/players/:id" element={<Player />} />
          <Route path="/live" element={user ? <MatchCentre /> : <Navigate to="/login" replace />} />
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  );
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthProvider><App /></AuthProvider></BrowserRouter>);
