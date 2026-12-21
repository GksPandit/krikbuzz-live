import { createContext, useContext, useEffect, useState } from 'react';
import { api, message } from './api';
const Ctx = createContext();
export const useAuth = () => useContext(Ctx);
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!localStorage.getItem('token'));
  const [error, setError] = useState('');
  function restore() {
    setLoading(true); setError('');
    api.get('/api/auth/me').then(r => setUser(r.data.user))
      .catch(e => e.response?.status === 401 ? localStorage.removeItem('token') : setError(message(e)))
      .finally(() => setLoading(false));
  }
  useEffect(() => { if (localStorage.getItem('token')) restore(); }, []);
  async function sign(path, body) {
    const { data } = await api.post(`/api/auth/${path}`, body);
    localStorage.setItem('token', data.token);
    setUser(data.user); setError('');
  }
  const logout = () => { localStorage.removeItem('token'); setUser(null); };
  return <Ctx.Provider value={{ user, loading, error, restore, sign, logout }}>{children}</Ctx.Provider>;
}
