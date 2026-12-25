import axios from 'axios';
import { API_URL } from './config';
export const api = axios.create({ baseURL: API_URL, timeout: 60000 });
api.interceptors.request.use(c => {
  const t = localStorage.getItem('token');
  if (t) c.headers.Authorization = `Bearer ${t}`;
  return c;
});
export const message = e => e.response?.data?.error ?? 'Cannot reach the server. Please try again.';
