// The only place that reads VITE_API_URL. Vite bakes it in at build time, so redeploy after changing it.
const raw = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:4000' : '')).trim().replace(/\/+$/, '');
if (!raw) console.error('VITE_API_URL is not set for this build: API calls will go to the frontend host and fail.');
export const API_URL = raw;
export const WS_URL = raw.replace(/^http/, 'ws'); // https -> wss, http -> ws
